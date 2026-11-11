package integration

import (
	"net/http"
	"testing"
)

const proBilling = "/api/v1/professional/me/billing"
const proEstablishment = "/api/v1/professional/me/establishment"

func TestIndependentProfessional(t *testing.T) {
	e := newEnv(t)
	ind := e.register("independent", nil)
	if len(ind.Codes) == 0 {
		t.Fatal("an independent has no manager to reset her password: she needs recovery codes")
	}
	login := e.login(ind.Username, ind.Password).expect(http.StatusOK).JSON()
	if login["user"].(map[string]any)["independent"] != true {
		t.Fatalf("login must flag the account as independent: %v", login["user"])
	}

	// She stays solo: the manager space is closed to her.
	e.post("/api/v1/manager/profiles", ind.Token, map[string]any{"display_name": "Autre", "username": uniq("x"), "password": pwd}).expect(http.StatusForbidden)
	e.get("/api/v1/manager/establishment", ind.Token).expect(http.StatusForbidden)
	e.get("/api/v1/billing/subscription", ind.Token).expect(http.StatusForbidden)

	est := e.get(proEstablishment, ind.Token).expect(http.StatusOK).JSON()
	if est["display_name"] != ind.Username {
		t.Fatalf("establishment must start with her pseudo: %v", est["display_name"])
	}
	if name := e.get("/api/v1/professional/me", ind.Token).expect(http.StatusOK).JSON()["display_name"]; name != ind.Username {
		t.Fatalf("profile must start with her pseudo: %v", name)
	}
	region, city := regionCity(e)
	e.put(proEstablishment, ind.Token, map[string]any{"display_name": "Mia", "legal_name": "Mia L.", "description": "", "region_id": region, "city_id": city,
		"opening_hours": map[string]any{}, "address_public": false}).expect(http.StatusOK)

	profile := e.get("/api/v1/professional/me", ind.Token).expect(http.StatusOK).JSON()
	if profile["status"] != "DRAFT" {
		t.Fatalf("status before payment: %v", profile["status"])
	}

	e.post(proBilling+"/subscription", ind.Token, map[string]any{"plan_code": "establishment-weekly"}).expect(http.StatusUnprocessableEntity)
	p := e.post(proBilling+"/subscription", ind.Token, map[string]any{}).expect(http.StatusCreated).JSON()
	if p["amount_cents"] != float64(3000) {
		t.Fatalf("independent price: %v", p["amount_cents"])
	}
	e.payIPN(p["id"].(string), "finished", "1.0", "1.0").expect(http.StatusOK)
	view := e.get(proBilling+"/subscription", ind.Token).expect(http.StatusOK).JSON()
	if view["plan"].(map[string]any)["interval_days"] != float64(7) || view["reminder"].(map[string]any)["level"] != "none" {
		t.Fatalf("weekly plan right after payment: %v %v", view["plan"], view["reminder"])
	}

	profile = e.get("/api/v1/professional/me", ind.Token).expect(http.StatusOK).JSON()
	if profile["publication"].(map[string]any)["published"] != true {
		t.Fatalf("paying must publish her profile: %v", profile["publication"])
	}
	public := e.browse("/api/v1/profiles/" + profile["slug"].(string)).expect(http.StatusOK).JSON()["establishment"].(map[string]any)
	if public["independent"] != true || public["display_name"] != "" {
		t.Fatalf("public profile must not show an establishment: %v", public)
	}
	e.browse("/api/v1/establishments/" + public["slug"].(string)).expect(http.StatusNotFound)
	card := e.browse("/api/v1/profiles").expect(http.StatusOK).JSON()["items"].([]any)[0].(map[string]any)["establishment"].(map[string]any)
	if card["independent"] != true || card["display_name"] != "" {
		t.Fatalf("public card must not show an establishment: %v", card)
	}
	invoices := e.get(proBilling+"/invoices", ind.Token).expect(http.StatusOK).JSON()["items"].([]any)
	if len(invoices) != 1 {
		t.Fatalf("invoices: %d", len(invoices))
	}
	e.get(proBilling+"/invoices/"+invoices[0].(map[string]any)["id"].(string)+"/pdf", ind.Token).expect(http.StatusOK)
}

// A professional employed by a house must not reach its billing or identity.
func TestIndependentRoutesAreClosedToOthers(t *testing.T) {
	e := newEnv(t)
	m, _ := e.readyManager()
	employed, _ := e.hire(m, "Lola")
	if v, ok := e.login(employed.Username, employed.Password).expect(http.StatusOK).JSON()["user"].(map[string]any)["independent"]; ok {
		t.Fatalf("employed professional flagged independent: %v", v)
	}
	for _, path := range []string{proEstablishment, proBilling + "/subscription", proBilling + "/payments", proBilling + "/invoices"} {
		e.get(path, employed.Token).expect(http.StatusForbidden)
		e.get(path, m.Token).expect(http.StatusForbidden)
		e.get(path, "").expect(http.StatusUnauthorized)
	}
	e.put(proEstablishment, employed.Token, map[string]any{"display_name": "Volée"}).expect(http.StatusForbidden)
	e.post(proBilling+"/subscription", employed.Token, map[string]any{}).expect(http.StatusForbidden)
}

// With no manager above her, the admin handles her account like a manager's.
func TestAdminOnIndependent(t *testing.T) {
	e := newEnv(t)
	adm := e.adminAccount()
	ind := e.register("independent", nil)
	e.post("/api/v1/admin/users/"+ind.ID+"/password-reset", adm.Token, map[string]any{"reason": "codes perdus"}).expect(http.StatusOK)

	ind = e.register("independent", nil)
	slug := e.get(proEstablishment, ind.Token).expect(http.StatusOK).JSON()["slug"].(string)
	p := e.post(proBilling+"/subscription", ind.Token, map[string]any{}).expect(http.StatusCreated).JSON()
	e.payIPN(p["id"].(string), "finished", "1.0", "1.0").expect(http.StatusOK)
	e.del("/api/v1/admin/users/"+ind.ID, adm.Token, map[string]any{"reason": "demande"}).expect(http.StatusNoContent)
	e.browse("/api/v1/establishments/" + slug).expect(http.StatusNotFound)
	var status string
	e.db.Gorm.Raw(`SELECT s.status FROM subscriptions s JOIN establishments e ON e.id = s.establishment_id WHERE e.slug = ?`, slug).Scan(&status)
	if status != "CANCELED" {
		t.Fatalf("subscription of a deleted independent: %q", status)
	}
}

// Houses keep their own price and cannot pick the independent plan.
func TestPlansAreSeparated(t *testing.T) {
	e := newEnv(t)
	code := func(path string) string {
		items := e.browse(path).expect(http.StatusOK).JSON()["items"].([]any)
		if len(items) != 1 {
			t.Fatalf("%s: %d plans", path, len(items))
		}
		return items[0].(map[string]any)["code"].(string)
	}
	if got := code("/api/v1/billing/plans"); got != "establishment-weekly" {
		t.Fatalf("house plan: %s", got)
	}
	if got := code("/api/v1/billing/plans?audience=independent"); got != "independent-weekly" {
		t.Fatalf("independent plan: %s", got)
	}
	m, _ := e.readyManager()
	e.post("/api/v1/billing/subscription", m.Token, map[string]any{"plan_code": "independent-weekly"}).expect(http.StatusUnprocessableEntity)
	p := e.post("/api/v1/billing/subscription", m.Token, map[string]any{}).expect(http.StatusCreated).JSON()
	if p["amount_cents"] != float64(10000) {
		t.Fatalf("house price changed: %v", p["amount_cents"])
	}
}

// Typing a city is enough: the commune resolves its département and région.
func TestIndependentLocationFromCommune(t *testing.T) {
	e := newEnv(t)
	ind := e.register("independent", nil)

	items := e.browse("/api/v1/communes?q=colombes").expect(http.StatusOK).JSON()["items"].([]any)
	if len(items) == 0 {
		t.Fatal("no commune found for colombes")
	}
	colombes := items[0].(map[string]any)
	dep := colombes["departement"].(map[string]any)
	if colombes["name"] != "Colombes" || colombes["postal_code"] != "92700" || dep["slug"] != "92-hauts-de-seine" {
		t.Fatalf("colombes must come first, in the 92: %v", colombes)
	}
	if byCode := e.browse("/api/v1/communes?q=92700").expect(http.StatusOK).JSON()["items"].([]any); len(byCode) == 0 {
		t.Fatal("postal code search returned nothing")
	}

	est := e.put(proEstablishment+"/location", ind.Token, map[string]any{
		"commune_id": colombes["id"], "address": "1 rue de la Paix", "address_public": false}).expect(http.StatusOK).JSON()
	if est["city"].(map[string]any)["id"] != dep["id"] || est["region"].(map[string]any)["id"] != colombes["region"].(map[string]any)["id"] {
		t.Fatalf("département and région must follow the commune: %v %v", est["city"], est["region"])
	}
	if est["commune"].(map[string]any)["name"] != "Colombes" || est["address"] != "1 rue de la Paix" {
		t.Fatalf("commune and address: %v %v", est["commune"], est["address"])
	}

	e.put(proEstablishment+"/location", ind.Token, map[string]any{"commune_id": "00000000-0000-0000-0000-000000000000", "address_public": false}).
		expect(http.StatusUnprocessableEntity)

	// Picking another département by hand in the full form drops the commune.
	region, city := regionCity(e)
	if city != dep["id"] {
		est = e.put(proEstablishment, ind.Token, map[string]any{"display_name": "Mia", "legal_name": "", "description": "", "region_id": region, "city_id": city,
			"opening_hours": map[string]any{}, "address_public": false}).expect(http.StatusOK).JSON()
		if est["commune"] != nil {
			t.Fatalf("commune must be dropped with another département: %v", est["commune"])
		}
	}
}

// The independent login page refuses a professional whose account is run by a house.
func TestHouseProfessionalCannotUseIndependentLogin(t *testing.T) {
	e := newEnv(t)
	m, _ := e.readyManager()
	pro, _ := e.hire(m, "Lina")
	space := map[string]any{"username": pro.Username, "password": pro.Password, "space": "independent"}
	r := e.post("/api/v1/auth/login", "", space).expect(http.StatusForbidden)
	if r.problemCode() != "house_managed_account" {
		t.Fatalf("code: %s", r.problemCode())
	}
	if refreshCookie(r) != "" {
		t.Fatal("a refused login must not open a session")
	}
	// A wrong password still answers 401: the account type is never revealed.
	space["password"] = "wrong-password-123"
	e.post("/api/v1/auth/login", "", space).expect(http.StatusUnauthorized)
	e.login(pro.Username, pro.Password).expect(http.StatusOK)

	ind := e.register("independent", nil)
	e.post("/api/v1/auth/login", "", map[string]any{"username": ind.Username, "password": ind.Password, "space": "independent"}).expect(http.StatusOK)
	e.post("/api/v1/auth/login", "", map[string]any{"username": ind.Username, "password": ind.Password, "space": "nope"}).expect(http.StatusUnprocessableEntity)
}
