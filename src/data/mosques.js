/**
 * Curated directory of Ahmadiyya Muslim Mosques & Namaz Centers
 * with coordinates for nearest-mosque lookup and one-tap Maps directions.
 */

import { GOOGLE_MAPS_DIR_URL, APPLE_MAPS_DIR_URL } from '../config.js';

export const AHMADIYYA_MOSQUES = [
  // Greater Toronto Area & Ontario
  {
    id: 'baitul-ghaffar',
    name: 'Baitul Ghaffār',
    type: 'Namaz Center',
    address: '5420 Kirby Rd, Vaughan, ON L4H 0H6, Canada',
    shortAddress: '5420 Kirby Rd',
    city: 'Vaughan, ON',
    lat: 43.8412,
    lng: -79.6075,
    tz: 'America/Toronto'
  },
  {
    id: 'baitul-islam',
    name: 'Baitul Islam Mosque',
    type: 'Mosque (HQ Canada)',
    address: '10610 Jane St, Maple, ON L6A 3A2, Canada',
    shortAddress: '10610 Jane St',
    city: 'Maple, ON',
    lat: 43.8768,
    lng: -79.5326,
    tz: 'America/Toronto'
  },
  {
    id: 'baitul-hamd',
    name: 'Baitul Hamd Mosque',
    type: 'Mosque',
    address: '1194 Matheson Blvd E, Mississauga, ON L4W 1R2, Canada',
    shortAddress: '1194 Matheson Blvd E',
    city: 'Mississauga, ON',
    lat: 43.6272,
    lng: -79.6347,
    tz: 'America/Toronto'
  },
  {
    id: 'baitul-afiyat-scarborough',
    name: "Baitul 'Afiyat Mosque",
    type: 'Mosque',
    address: '255 Old Kingston Rd, Scarborough, ON M1C 1B3, Canada',
    shortAddress: '255 Old Kingston Rd',
    city: 'Scarborough, ON',
    lat: 43.7885,
    lng: -79.1674,
    tz: 'America/Toronto'
  },
  {
    id: 'baitul-hanif',
    name: 'Baitul Hanif Mosque',
    type: 'Mosque',
    address: '63 Barker Ave, Toronto, ON M4C 2N5, Canada',
    shortAddress: '63 Barker Ave',
    city: 'Toronto, ON',
    lat: 43.6941,
    lng: -79.3177,
    tz: 'America/Toronto'
  },
  {
    id: 'baitul-mahdi',
    name: 'Baitul Mahdi Mosque',
    type: 'Mosque',
    address: '3505 Salem Rd, Pickering, ON L0H 1J0, Canada',
    shortAddress: '3505 Salem Rd',
    city: 'Pickering, ON',
    lat: 43.9163,
    lng: -79.0432,
    tz: 'America/Toronto'
  },
  {
    id: 'hadiqa-ahmad',
    name: 'Hadiqa Ahmad',
    type: 'Mosque / Center',
    address: '3999 10th Side Rd, Bradford, ON L3Z 2A5, Canada',
    shortAddress: '3999 10th Side Rd',
    city: 'Bradford, ON',
    lat: 44.1157,
    lng: -79.5914,
    tz: 'America/Toronto'
  },
  {
    id: 'baitun-nur-hamilton',
    name: 'Baitun Nur Mosque (Hamilton)',
    type: 'Mosque',
    address: '2301 King St E, Hamilton, ON L8K 1X6, Canada',
    shortAddress: '2301 King St E',
    city: 'Hamilton, ON',
    lat: 43.2266,
    lng: -79.7945,
    tz: 'America/Toronto'
  },
  {
    id: 'baitul-karim-cambridge',
    name: 'Baitul Karim Mosque',
    type: 'Mosque',
    address: '5 Elliott St, Cambridge, ON N1R 2J3, Canada',
    shortAddress: '5 Elliott St',
    city: 'Cambridge, ON',
    lat: 43.3578,
    lng: -80.3095,
    tz: 'America/Toronto'
  },
  {
    id: 'maryam-mosque',
    name: 'Maryam Mosque',
    type: 'Mosque',
    address: '110 Line 7 South, Oro-Medonte, ON L0L 2X0, Canada',
    shortAddress: '110 Line 7 South',
    city: 'Oro-Medonte, ON',
    lat: 44.4426,
    lng: -79.5582,
    tz: 'America/Toronto'
  },
  {
    id: 'baitul-ahad-london',
    name: 'Baitul Ahad Mosque',
    type: 'Mosque',
    address: '546 Beaverbrook Ave, London, ON N6H 2M6, Canada',
    shortAddress: '546 Beaverbrook Ave',
    city: 'London, ON',
    lat: 42.9896,
    lng: -81.3093,
    tz: 'America/Toronto'
  },
  {
    id: 'baitur-rasheed-london',
    name: 'Baitur-Rasheed Mosque',
    type: 'Mosque',
    address: '70 Charterhouse Cres, London, ON N5W 5V5, Canada',
    shortAddress: '70 Charterhouse Cres',
    city: 'London, ON',
    lat: 43.0056,
    lng: -81.1869,
    tz: 'America/Toronto'
  },
  {
    id: 'baitul-ehsan-windsor',
    name: 'Baitul Ehsan Mosque',
    type: 'Mosque',
    address: '1957 Head Ave, Windsor, ON N8W 1V7, Canada',
    shortAddress: '1957 Head Ave',
    city: 'Windsor, ON',
    lat: 42.2923,
    lng: -82.9998,
    tz: 'America/Toronto'
  },
  {
    id: 'baitul-baseer-trenton',
    name: 'Baitul Baseer Mosque',
    type: 'Mosque',
    address: '18 Stockdale Rd, Trenton, ON K8V 5P6, Canada',
    shortAddress: '18 Stockdale Rd',
    city: 'Trenton, ON',
    lat: 44.1422,
    lng: -77.5902,
    tz: 'America/Toronto'
  },
  {
    id: 'baitun-naseer-ottawa',
    name: 'Baitun Naseer Mosque',
    type: 'Mosque',
    address: '2620 Market St, Cumberland, ON K4C 1A3, Canada',
    shortAddress: '2620 Market St',
    city: 'Ottawa, ON',
    lat: 45.5186,
    lng: -75.4114,
    tz: 'America/Toronto'
  },
  {
    id: 'baitun-nasir-cornwall',
    name: 'Masjid Baitun Nasir',
    type: 'Mosque',
    address: '341 Balmoral Ave, Cornwall, ON K6H 3G6, Canada',
    shortAddress: '341 Balmoral Ave',
    city: 'Cornwall, ON',
    lat: 45.0332,
    lng: -74.7429,
    tz: 'America/Toronto'
  },
  // Rest of Canada
  {
    id: 'al-nusrat-montreal',
    name: 'Al-Nusrat Mosque',
    type: 'Mosque',
    address: '9899 Boulevard St-Michel, Montreal, QC H1H 5G7, Canada',
    shortAddress: '9899 Boul St-Michel',
    city: 'Montreal, QC',
    lat: 45.5819,
    lng: -73.6317,
    tz: 'America/Toronto'
  },
  {
    id: 'baitun-nur-calgary',
    name: 'Baitun Nur Mosque',
    type: 'Mosque',
    address: '4353 54 Ave NE, Calgary, AB T3J 4L3, Canada',
    shortAddress: '4353 54 Ave NE',
    city: 'Calgary, AB',
    lat: 51.1021,
    lng: -113.9729,
    tz: 'America/Edmonton'
  },
  {
    id: 'baitul-hadi-edmonton',
    name: 'Baitul Hadi Mosque',
    type: 'Mosque',
    address: '7005 98 Ave NW, Edmonton, AB T6A 0A6, Canada',
    shortAddress: '7005 98 Ave NW',
    city: 'Edmonton, AB',
    lat: 53.5359,
    lng: -113.4375,
    tz: 'America/Edmonton'
  },
  {
    id: 'baitur-rahman-delta',
    name: 'Baitur Rahman Mosque',
    type: 'Mosque',
    address: '9570 River Rd, Delta, BC V4G 1B5, Canada',
    shortAddress: '9570 River Rd',
    city: 'Delta / Vancouver, BC',
    lat: 49.1765,
    lng: -122.9598,
    tz: 'America/Vancouver'
  },
  {
    id: 'baitul-afiyat-saskatoon',
    name: 'Baitul Afiyat Mosque',
    type: 'Mosque',
    address: '101 Boychuk Dr, Saskatoon, SK S7H 4C6, Canada',
    shortAddress: '101 Boychuk Dr',
    city: 'Saskatoon, SK',
    lat: 52.1044,
    lng: -106.5653,
    tz: 'America/Regina'
  },
  {
    id: 'mahmood-mosque-regina',
    name: 'Mahmood Mosque',
    type: 'Mosque',
    address: '3810 Eastgate Dr, Regina, SK S4Z 1A5, Canada',
    shortAddress: '3810 Eastgate Dr',
    city: 'Regina, SK',
    lat: 50.4535,
    lng: -104.5276,
    tz: 'America/Regina'
  },
  {
    id: 'baitul-hafeez-sydney',
    name: 'Baitul Hafeez Mosque',
    type: 'Mosque',
    address: '1098 Grand Lake Rd, Sydney, NS B1M 1A2, Canada',
    shortAddress: '1098 Grand Lake Rd',
    city: 'Sydney, NS',
    lat: 46.1619,
    lng: -60.1197,
    tz: 'America/Halifax'
  },
  // Major US & UK Ahmadiyya Mosques
  {
    id: 'baitur-rahman-md',
    name: 'Baitur Rahman Mosque',
    type: 'Mosque (HQ USA)',
    address: '15000 Good Hope Rd, Silver Spring, MD 20905, USA',
    shortAddress: '15000 Good Hope Rd',
    city: 'Silver Spring, MD',
    lat: 39.1032,
    lng: -76.9822,
    tz: 'America/New_York'
  },
  {
    id: 'masjid-sadiq-chicago',
    name: 'Al-Sadiq Mosque',
    type: 'Mosque',
    address: '4448 S Wabash Ave, Chicago, IL 60653, USA',
    shortAddress: '4448 S Wabash Ave',
    city: 'Chicago, IL',
    lat: 41.8134,
    lng: -87.6248,
    tz: 'America/Chicago'
  },
  {
    id: 'baitul-hameed-chino',
    name: 'Baitul Hameed Mosque',
    type: 'Mosque',
    address: '11941 Ramona Ave, Chino, CA 91710, USA',
    shortAddress: '11941 Ramona Ave',
    city: 'Chino, CA',
    lat: 34.0369,
    lng: -117.6974,
    tz: 'America/Los_Angeles'
  },
  {
    id: 'baitul-futuh-london',
    name: 'Baitul Futuh Mosque',
    type: 'Mosque',
    address: '181 London Rd, Morden SM4 5PT, UK',
    shortAddress: '181 London Rd, Morden',
    city: 'London, UK',
    lat: 51.3958,
    lng: -0.1984,
    tz: 'Europe/London'
  },
  {
    id: 'mubarak-mosque-tilford',
    name: 'Mubarak Mosque (Islamabad)',
    type: 'Mosque (Intl HQ)',
    address: 'Sheephatch Ln, Tilford, Farnham GU10 2AQ, UK',
    shortAddress: 'Islamabad, Tilford',
    city: 'Tilford, UK',
    lat: 51.1869,
    lng: -0.7453,
    tz: 'Europe/London'
  }
];

export const POPULAR_CITIES = [
  { name: 'Vaughan / Woodbridge, ON', lat: 43.8412, lng: -79.6075, tz: 'America/Toronto' },
  { name: 'Toronto, ON', lat: 43.6532, lng: -79.3832, tz: 'America/Toronto' },
  { name: 'Mississauga, ON', lat: 43.5890, lng: -79.6441, tz: 'America/Toronto' },
  { name: 'Brampton, ON', lat: 43.7315, lng: -79.7624, tz: 'America/Toronto' },
  { name: 'Ottawa, ON', lat: 45.4215, lng: -75.6972, tz: 'America/Toronto' },
  { name: 'Montreal, QC', lat: 45.5017, lng: -73.5673, tz: 'America/Toronto' },
  { name: 'Calgary, AB', lat: 51.0447, lng: -114.0719, tz: 'America/Edmonton' },
  { name: 'Edmonton, AB', lat: 53.5461, lng: -113.4938, tz: 'America/Edmonton' },
  { name: 'Vancouver, BC', lat: 49.2827, lng: -123.1207, tz: 'America/Vancouver' },
  { name: 'New York, NY', lat: 40.7128, lng: -74.0060, tz: 'America/New_York' },
  { name: 'Chicago, IL', lat: 41.8781, lng: -87.6298, tz: 'America/Chicago' },
  { name: 'Los Angeles, CA', lat: 34.0522, lng: -118.2437, tz: 'America/Los_Angeles' },
  { name: 'London, UK', lat: 51.5074, lng: -0.1278, tz: 'Europe/London' }
];

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestMosques(lat, lng, limit = 6) {
  return AHMADIYYA_MOSQUES.map((m) => ({
    ...m,
    distanceKm: haversineKm(lat, lng, m.lat, m.lng)
  }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

export function getGoogleMapsUrl(mosque) {
  return `${GOOGLE_MAPS_DIR_URL}${encodeURIComponent(mosque.address)}`;
}

export function getAppleMapsUrl(mosque) {
  return `${APPLE_MAPS_DIR_URL}${encodeURIComponent(mosque.address)}&dirflg=d`;
}
