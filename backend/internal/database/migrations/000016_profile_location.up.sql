-- A professional of a house can set her own city and address. When set, her
-- département and région replace the house's ones in search and on her page.
ALTER TABLE professional_profiles
    ADD COLUMN commune_id     uuid REFERENCES communes(id) ON DELETE SET NULL,
    ADD COLUMN region_id      uuid REFERENCES regions(id) ON DELETE RESTRICT,
    ADD COLUMN city_id        uuid REFERENCES regions(id) ON DELETE RESTRICT,
    ADD COLUMN address        text CHECK (char_length(address) <= 300),
    ADD COLUMN address_public boolean NOT NULL DEFAULT false;
CREATE INDEX profiles_city_idx ON professional_profiles (city_id);
