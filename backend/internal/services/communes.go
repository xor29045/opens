package services

import (
	"context"
	"regexp"
	"strings"

	"github.com/google/uuid"
	"golang.org/x/text/unicode/norm"

	"opensex/backend/internal/apperr"
	"opensex/backend/internal/database"
	"opensex/backend/internal/models"
	"opensex/backend/internal/validators"
)

// CommuneView is a commune with the département (and région) it resolves to.
type CommuneView struct {
	Commune     models.Commune
	Departement models.Region
	Region      *models.Region
}

var (
	postalPrefix  = regexp.MustCompile(`^[0-9]{2,5}$`)
	nonSearchable = regexp.MustCompile(`[^a-z0-9 ]+`)
	spaces        = regexp.MustCompile(`\s+`)
)

// normalizeCommune mirrors communes.search_name: no accents, lower case,
// hyphens and apostrophes as spaces.
func normalizeCommune(s string) string {
	var b strings.Builder
	for _, r := range norm.NFD.String(s) {
		if r >= 0x300 && r <= 0x36f {
			continue
		}
		b.WriteRune(r)
	}
	out := strings.ToLower(b.String())
	out = strings.NewReplacer("-", " ", "'", " ", "’", " ").Replace(out)
	out = nonSearchable.ReplaceAllString(out, "")
	return strings.TrimSpace(spaces.ReplaceAllString(out, " "))
}

func (s *CatalogService) SearchCommunes(ctx context.Context, q string) ([]CommuneView, error) {
	q = strings.TrimSpace(q)
	var search, postal string
	if postalPrefix.MatchString(q) {
		postal = q
	} else if search = normalizeCommune(q); len(search) < 2 {
		return []CommuneView{}, nil
	}
	if len(q) > 80 {
		return nil, apperr.Invalid("q", "too_long")
	}
	rows, err := s.Repos.Taxonomy.SearchCommunes(ctx, search, postal, 15)
	if err != nil {
		return nil, apperr.Internal(err)
	}
	return s.communeViews(ctx, rows)
}

func (s *Services) communeViews(ctx context.Context, rows []models.Commune) ([]CommuneView, error) {
	ids := make([]uuid.UUID, 0, len(rows))
	for _, c := range rows {
		ids = append(ids, c.DepartementID)
	}
	deps, err := s.Repos.Taxonomy.RegionsByIDs(ctx, ids)
	if err != nil {
		return nil, apperr.Internal(err)
	}
	var parentIDs []uuid.UUID
	for _, d := range deps {
		if d.ParentID != nil {
			parentIDs = append(parentIDs, *d.ParentID)
		}
	}
	parents, err := s.Repos.Taxonomy.RegionsByIDs(ctx, parentIDs)
	if err != nil {
		return nil, apperr.Internal(err)
	}
	out := make([]CommuneView, 0, len(rows))
	for _, c := range rows {
		d, ok := deps[c.DepartementID]
		if !ok {
			continue
		}
		v := CommuneView{Commune: c, Departement: d}
		if d.ParentID != nil {
			if p, ok := parents[*d.ParentID]; ok {
				v.Region = &p
			}
		}
		out = append(out, v)
	}
	return out, nil
}

type LocationInput struct {
	CommuneID     *uuid.UUID
	Address       *string
	AddressPublic bool
}

// Location is a validated LocationInput, with the département (CityID) and
// the région derived from the commune.
type Location struct {
	CommuneID, CityID, RegionID *uuid.UUID
	Address                     *string
	AddressPublic               bool
}

func (s *Services) resolveLocation(ctx context.Context, in LocationInput) (*Location, error) {
	var c apperr.Collector
	loc := &Location{CommuneID: in.CommuneID}
	if in.Address != nil {
		a, code := validators.PlainText(*in.Address, 300)
		if code != "" {
			c.Add("address", code)
		} else if a != "" {
			loc.Address = &a
		}
	}
	loc.AddressPublic = in.AddressPublic && loc.Address != nil
	if in.CommuneID != nil {
		cm, err := s.Repos.Taxonomy.CommuneByID(ctx, *in.CommuneID)
		switch {
		case database.IsNotFound(err):
			c.Add("commune_id", "unknown_commune")
		case err != nil:
			return nil, apperr.Internal(err)
		default:
			dep, err := s.Repos.Taxonomy.RegionByID(ctx, cm.DepartementID)
			if err != nil {
				return nil, apperr.Internal(err)
			}
			if !dep.IsActive || dep.ParentID == nil {
				c.Add("commune_id", "unknown_commune")
			}
			loc.CityID, loc.RegionID = &dep.ID, dep.ParentID
		}
	}
	if err := c.Err(); err != nil {
		return nil, err
	}
	return loc, nil
}
