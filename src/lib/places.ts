export interface Place {
  name: string;
  province: string;
  lat: number;
  lon: number;
}

export const PROVINCES = [
  'Eastern Cape',
  'Free State',
  'Gauteng',
  'KwaZulu-Natal',
  'Limpopo',
  'Mpumalanga',
  'Northern Cape',
  'North West',
  'Western Cape',
] as const;

export const CITIES: Place[] = [
  { name: 'Johannesburg', province: 'Gauteng', lat: -26.2041, lon: 28.0473 },
  { name: 'Pretoria', province: 'Gauteng', lat: -25.7479, lon: 28.2293 },
  { name: 'Soweto', province: 'Gauteng', lat: -26.2678, lon: 27.8585 },
  { name: 'Sandton', province: 'Gauteng', lat: -26.1076, lon: 28.0567 },
  { name: 'Midrand', province: 'Gauteng', lat: -25.9992, lon: 28.1262 },
  { name: 'Centurion', province: 'Gauteng', lat: -25.8603, lon: 28.1894 },
  { name: 'Benoni', province: 'Gauteng', lat: -26.1885, lon: 28.3208 },
  { name: 'Vereeniging', province: 'Gauteng', lat: -26.6731, lon: 27.9261 },
  { name: 'Cape Town', province: 'Western Cape', lat: -33.9249, lon: 18.4241 },
  { name: 'Stellenbosch', province: 'Western Cape', lat: -33.9321, lon: 18.8602 },
  { name: 'Paarl', province: 'Western Cape', lat: -33.7342, lon: 18.9621 },
  { name: 'Worcester', province: 'Western Cape', lat: -33.6465, lon: 19.4485 },
  { name: 'George', province: 'Western Cape', lat: -33.963, lon: 22.4617 },
  { name: 'Mossel Bay', province: 'Western Cape', lat: -34.1831, lon: 22.146 },
  { name: 'Durban', province: 'KwaZulu-Natal', lat: -29.8587, lon: 31.0218 },
  { name: 'Pietermaritzburg', province: 'KwaZulu-Natal', lat: -29.6006, lon: 30.3794 },
  { name: 'Richards Bay', province: 'KwaZulu-Natal', lat: -28.783, lon: 32.0377 },
  { name: 'Newcastle', province: 'KwaZulu-Natal', lat: -27.7577, lon: 29.9318 },
  { name: 'Ladysmith', province: 'KwaZulu-Natal', lat: -28.5593, lon: 29.7783 },
  { name: 'Gqeberha', province: 'Eastern Cape', lat: -33.9608, lon: 25.6022 },
  { name: 'East London', province: 'Eastern Cape', lat: -33.0153, lon: 27.9116 },
  { name: 'Mthatha', province: 'Eastern Cape', lat: -31.5889, lon: 28.7844 },
  { name: 'Makhanda', province: 'Eastern Cape', lat: -33.3042, lon: 26.5328 },
  { name: 'Bloemfontein', province: 'Free State', lat: -29.0852, lon: 26.1596 },
  { name: 'Welkom', province: 'Free State', lat: -27.9774, lon: 26.7348 },
  { name: 'Bethlehem', province: 'Free State', lat: -28.2308, lon: 28.307 },
  { name: 'Polokwane', province: 'Limpopo', lat: -23.9045, lon: 29.4689 },
  { name: 'Thohoyandou', province: 'Limpopo', lat: -22.9456, lon: 30.4849 },
  { name: 'Mokopane', province: 'Limpopo', lat: -24.1944, lon: 29.0097 },
  { name: 'Tzaneen', province: 'Limpopo', lat: -23.8332, lon: 30.1635 },
  { name: 'Mbombela', province: 'Mpumalanga', lat: -25.4753, lon: 30.9694 },
  { name: 'Emalahleni', province: 'Mpumalanga', lat: -25.8713, lon: 29.2332 },
  { name: 'Secunda', province: 'Mpumalanga', lat: -26.5, lon: 29.17 },
  { name: 'Kimberley', province: 'Northern Cape', lat: -28.7282, lon: 24.7499 },
  { name: 'Upington', province: 'Northern Cape', lat: -28.4478, lon: 21.2561 },
  { name: 'Springbok', province: 'Northern Cape', lat: -29.6643, lon: 17.8865 },
  { name: 'Mahikeng', province: 'North West', lat: -25.8652, lon: 25.6443 },
  { name: 'Potchefstroom', province: 'North West', lat: -26.7145, lon: 27.097 },
  { name: 'Rustenburg', province: 'North West', lat: -25.6676, lon: 27.2421 },
  { name: 'Klerksdorp', province: 'North West', lat: -26.8521, lon: 26.6667 },
];

const PROVINCE_ALIASES: Record<string, string> = {
  kzn: 'KwaZulu-Natal',
  gp: 'Gauteng',
  wc: 'Western Cape',
  ec: 'Eastern Cape',
  nc: 'Northern Cape',
  nw: 'North West',
  fs: 'Free State',
  lp: 'Limpopo',
  mp: 'Mpumalanga',
};

const norm = (s: string) => s.trim().toLowerCase();

// Common alternative names seen on event pages.
const ALIASES: Record<string, string> = {
  'port elizabeth': 'gqeberha',
  grahamstown: 'makhanda',
  nelspruit: 'mbombela',
  witbank: 'emalahleni',
  jozi: 'johannesburg',
  joburg: 'johannesburg',
  tshwane: 'pretoria',
  // Suburbs and satellite towns that event pages use as the "city".
  braamfontein: 'johannesburg',
  rosebank: 'johannesburg',
  sandton: 'johannesburg',
  midrand: 'johannesburg',
  randburg: 'johannesburg',
  fourways: 'johannesburg',
  hatfield: 'pretoria',
  centurion: 'pretoria',
  rondebosch: 'cape town',
  claremont: 'cape town',
  woodstock: 'cape town',
  observatory: 'cape town',
  bellville: 'cape town',
  umhlanga: 'durban',
  westville: 'durban',
};

export function findCity(name?: string | null): Place | undefined {
  if (!name) return undefined;
  const n = norm(name);
  const key = ALIASES[n] ?? n;
  return CITIES.find((c) => norm(c.name) === key);
}

export function findProvince(name?: string | null): string | undefined {
  if (!name) return undefined;
  const n = norm(name);
  const key = PROVINCE_ALIASES[n] ? norm(PROVINCE_ALIASES[n]) : n;
  return PROVINCES.find((p) => norm(p) === key);
}
