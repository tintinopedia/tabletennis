/** Shared by the chess-results route and the "Fetch new tournaments" button (no server-only imports here) */
export const MH_CITIES = ["Mumbai", "Thane", "Navi Mumbai", "Kalyan", "Vasai", "Panvel", "Pune", "Pimpri", "Nagpur", "Nashik", "Aurangabad", "Sambhajinagar", "Kolhapur", "Solapur", "Sangli", "Satara", "Amravati", "Akola", "Jalgaon", "Nanded", "Latur", "Ahmednagar", "Ratnagiri", "Chandrapur", "Dhule", "Baramati", "Maharashtra"];
export type CrUpcoming = { tnr: string; name: string; start: string; end: string; url: string; city: string };
