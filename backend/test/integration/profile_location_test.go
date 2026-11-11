package integration

import (
	"net/http"
	"testing"
)

func communeID(t *testing.T, e *env, q string) string {
	t.Helper()
	items := e.browse("/api/v1/communes?q=" + q).expect(http.StatusOK).JSON()["items"].([]any)
	if len(items) == 0 {
		t.Fatalf("no commune for %s", q)
	}
	return items[0].(map[string]any)["id"].(string)
}

// A house's professional sets her own city: it replaces the house's
// département (Paris) in search and on her public page.
func TestHouseProfessionalOwnLocation(t *testing.T) {
	e := newEnv(t)
	m, _ := e.readyManager()
	pro, id := e.publishedProfile(m, "")
	colombes := communeID(t, e, "colombes")

	p := e.put("/api/v1/professional/me/location", pro.Token, map[string]any{
		"commune_id": colombes, "address": "2 rue des Lilas", "address_public": true}).expect(http.StatusOK).JSON()
	loc := p["location"].(map[string]any)
	if loc["commune"].(map[string]any)["name"] != "Colombes" || loc["departement"].(map[string]any)["slug"] != "92-hauts-de-seine" {
		t.Fatalf("own location: %v", loc)
	}

	if n := len(e.browse("/api/v1/profiles?city=92-hauts-de-seine").expect(http.StatusOK).JSON()["items"].([]any)); n != 1 {
		t.Fatalf("search by her département: %d", n)
	}
	if n := len(e.browse("/api/v1/profiles?city=75-paris").expect(http.StatusOK).JSON()["items"].([]any)); n != 0 {
		t.Fatalf("she no longer follows the house's département: %d", n)
	}
	public := e.browse("/api/v1/profiles/" + p["slug"].(string)).expect(http.StatusOK).JSON()
	if public["establishment"].(map[string]any)["city"].(map[string]any)["slug"] != "92-hauts-de-seine" {
		t.Fatalf("public city: %v", public["establishment"])
	}
	if l := public["location"].(map[string]any); l["commune"] != "Colombes" || l["address"] != "2 rue des Lilas" {
		t.Fatalf("public location: %v", l)
	}

	// Her manager can set it too; clearing it falls back to the house.
	p = e.put("/api/v1/manager/profiles/"+id+"/location", m.Token, map[string]any{"commune_id": nil, "address_public": false}).
		expect(http.StatusOK).JSON()
	if p["location"].(map[string]any)["commune"] != nil {
		t.Fatalf("cleared location: %v", p["location"])
	}
	if n := len(e.browse("/api/v1/profiles?city=75-paris").expect(http.StatusOK).JSON()["items"].([]any)); n != 1 {
		t.Fatalf("back to the house's département: %d", n)
	}

	ind := e.register("independent", nil)
	e.put("/api/v1/professional/me/location", ind.Token, map[string]any{"commune_id": colombes, "address_public": false}).
		expect(http.StatusForbidden)
}

// Location filters (département and commune) and their counters.
func TestLocationFiltersAndCounts(t *testing.T) {
	e := newEnv(t)
	m, _ := e.readyManager()
	pro, _ := e.publishedProfile(m, "")
	e.put("/api/v1/professional/me/location", pro.Token, map[string]any{
		"commune_id": communeID(t, e, "colombes"), "address_public": false}).expect(http.StatusOK)

	counts := e.browse("/api/v1/locations").expect(http.StatusOK).JSON()
	deps := map[string]float64{}
	for _, d := range counts["departements"].([]any) {
		deps[d.(map[string]any)["slug"].(string)] = d.(map[string]any)["count"].(float64)
	}
	if deps["92-hauts-de-seine"] != 1 || deps["75-paris"] != 0 {
		t.Fatalf("département counts: %v", deps)
	}
	communes := counts["communes"].([]any)
	if len(communes) != 1 || communes[0].(map[string]any)["insee_code"] != "92025" || communes[0].(map[string]any)["count"] != float64(1) {
		t.Fatalf("commune counts: %v", communes)
	}

	if n := len(e.browse("/api/v1/profiles?commune=92025").expect(http.StatusOK).JSON()["items"].([]any)); n != 1 {
		t.Fatalf("commune filter: %d", n)
	}
	if n := len(e.browse("/api/v1/profiles?commune=92009").expect(http.StatusOK).JSON()["items"].([]any)); n != 0 {
		t.Fatalf("other commune (Bois-Colombes): %d", n)
	}
	e.browse("/api/v1/profiles?commune=xx").expect(http.StatusUnprocessableEntity)
	deck := e.post("/api/v1/discover", "", map[string]any{"filters": map[string]any{"commune": "92025"}}).expect(http.StatusOK).JSON()
	if len(deck["items"].([]any)) != 1 {
		t.Fatalf("deck commune filter: %v", deck["items"])
	}
}
