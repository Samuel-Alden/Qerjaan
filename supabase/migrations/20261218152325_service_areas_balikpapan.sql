-- M5: Balikpapan neighbourhoods (6 kecamatan, 34 kelurahan) for service areas.
-- Names: Kemendagri administrative codes (Permendagri 137/2017 and 72/2019),
--   as listed on id.wikipedia "Daftar kecamatan dan kelurahan di Kota Balikpapan".
-- Centres: representative points of the OpenStreetMap village boundaries
--   (Nominatim, looked up 2026-12-18). Data (c) OpenStreetMap contributors, ODbL.
--   Attribution is shown in the app footer.
-- Verify against local knowledge before launch (product owner spot check).

insert into public.service_areas (slug, city, district, name, centre, sort_order)
select v.slug, 'Balikpapan', v.district, v.name,
       extensions.st_setsrid(extensions.st_makepoint(v.lng, v.lat), 4326)::extensions.geography,
       v.sort_order
from (values
  ('balikpapan-barat-baru-ilir', 'Balikpapan Barat', 'Baru Ilir', 116.826575, -1.233367, 10), -- OSM relation/16235878
  ('balikpapan-barat-baru-tengah', 'Balikpapan Barat', 'Baru Tengah', 116.815288, -1.231416, 20), -- OSM relation/16235884
  ('balikpapan-barat-baru-ulu', 'Balikpapan Barat', 'Baru Ulu', 116.810329, -1.224917, 30), -- OSM relation/16235883
  ('balikpapan-barat-kariangau', 'Balikpapan Barat', 'Kariangau', 116.803883, -1.174342, 40), -- OSM relation/16235911
  ('balikpapan-barat-margasari', 'Balikpapan Barat', 'Margasari', 116.821447, -1.237526, 50), -- OSM relation/16235885
  ('balikpapan-barat-margo-mulyo', 'Balikpapan Barat', 'Margo Mulyo', 116.825389, -1.223224, 60), -- OSM relation/16235882
  ('balikpapan-kota-damai', 'Balikpapan Kota', 'Damai', 116.857710, -1.261008, 70), -- OSM relation/16235895
  ('balikpapan-kota-klandasan-ilir', 'Balikpapan Kota', 'Klandasan Ilir', 116.843049, -1.274397, 80), -- OSM relation/16235894
  ('balikpapan-kota-klandasan-ulu', 'Balikpapan Kota', 'Klandasan Ulu', 116.828254, -1.274762, 90), -- OSM relation/16235891
  ('balikpapan-kota-prapatan', 'Balikpapan Kota', 'Prapatan', 116.816972, -1.268683, 100), -- OSM relation/16235890
  ('balikpapan-kota-telaga-sari', 'Balikpapan Kota', 'Telaga Sari', 116.830828, -1.268136, 110), -- OSM relation/16235879
  ('balikpapan-selatan-damai-bahagia', 'Balikpapan Selatan', 'Damai Bahagia', 116.862977, -1.266108, 120), -- OSM relation/16235896
  ('balikpapan-selatan-damai-baru', 'Balikpapan Selatan', 'Damai Baru', 116.865387, -1.249493, 130), -- OSM relation/16235898
  ('balikpapan-selatan-gunung-bahagia', 'Balikpapan Selatan', 'Gunung Bahagia', 116.882129, -1.238865, 140), -- OSM relation/16235901
  ('balikpapan-selatan-sepinggan', 'Balikpapan Selatan', 'Sepinggan', 116.920126, -1.243059, 150), -- OSM relation/16235905
  ('balikpapan-selatan-sepinggan-baru', 'Balikpapan Selatan', 'Sepinggan Baru', 116.896215, -1.240837, 160), -- OSM relation/16235904
  ('balikpapan-selatan-sepinggan-raya', 'Balikpapan Selatan', 'Sepinggan Raya', 116.895614, -1.257613, 170), -- OSM relation/16235903
  ('balikpapan-selatan-sungai-nangka', 'Balikpapan Selatan', 'Sungai Nangka', 116.877038, -1.255936, 180), -- OSM relation/16235902
  ('balikpapan-tengah-gunung-sari-ilir', 'Balikpapan Tengah', 'Gunung Sari Ilir', 116.839819, -1.267021, 190), -- OSM relation/16235893
  ('balikpapan-tengah-gunung-sari-ulu', 'Balikpapan Tengah', 'Gunung Sari Ulu', 116.845937, -1.254359, 200), -- OSM relation/16235886
  ('balikpapan-tengah-karang-jati', 'Balikpapan Tengah', 'Karang Jati', 116.832840, -1.249124, 210), -- OSM relation/16235889
  ('balikpapan-tengah-karang-rejo', 'Balikpapan Tengah', 'Karang Rejo', 116.840075, -1.243236, 220), -- OSM relation/16235888
  ('balikpapan-tengah-mekar-sari', 'Balikpapan Tengah', 'Mekar Sari', 116.834401, -1.258890, 230), -- OSM relation/16235892
  ('balikpapan-tengah-sumber-rejo', 'Balikpapan Tengah', 'Sumber Rejo', 116.849978, -1.245725, 240), -- OSM relation/16235887
  ('balikpapan-timur-lamaru', 'Balikpapan Timur', 'Lamaru', 116.990964, -1.190580, 250), -- OSM relation/16235908
  ('balikpapan-timur-manggar', 'Balikpapan Timur', 'Manggar', 116.950196, -1.226931, 260), -- OSM relation/16235906
  ('balikpapan-timur-manggar-baru', 'Balikpapan Timur', 'Manggar Baru', 116.970076, -1.209125, 270), -- OSM relation/16235907
  ('balikpapan-timur-teritip', 'Balikpapan Timur', 'Teritip', 117.001193, -1.143479, 280), -- OSM relation/16235877
  ('balikpapan-utara-batu-ampar', 'Balikpapan Utara', 'Batu Ampar', 116.846155, -1.217788, 290), -- OSM relation/16235899
  ('balikpapan-utara-graha-indah', 'Balikpapan Utara', 'Graha Indah', 116.866020, -1.199392, 300), -- OSM relation/16235900
  ('balikpapan-utara-gunung-samarinda', 'Balikpapan Utara', 'Gunung Samarinda', 116.844787, -1.233703, 310), -- OSM relation/16235881
  ('balikpapan-utara-gunung-samarinda-baru', 'Balikpapan Utara', 'Gunung Samarinda Baru', 116.865163, -1.234340, 320), -- OSM relation/16235897
  ('balikpapan-utara-karang-joang', 'Balikpapan Utara', 'Karang Joang', 116.877929, -1.130214, 330), -- OSM relation/16235910
  ('balikpapan-utara-muara-rapak', 'Balikpapan Utara', 'Muara Rapak', 116.837700, -1.226967, 340) -- OSM relation/16235880
) as v (slug, district, name, lng, lat, sort_order);
