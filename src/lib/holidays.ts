/**
 * Indian forex (currency derivatives) settlement holidays, from NSE Clearing circular NCL/CD/71921
 * (22 Dec 2025) plus the 15 Jan 2026 Maharashtra election holiday. Add next year's list when NSE publishes it (late December).
 */
export const FX_HOLIDAYS: Record<string, string> = {
  "2026-01-15": "Municipal Corporation Elections, Maharashtra",
  "2026-01-26": "Republic Day",
  "2026-02-19": "Chhatrapati Shivaji Maharaj Jayanti",
  "2026-03-03": "Holi",
  "2026-03-19": "Gudhi Padwa",
  "2026-03-26": "Ram Navami",
  "2026-03-31": "Mahavir Jayanti",
  "2026-04-01": "Annual Bank Closing",
  "2026-04-03": "Good Friday",
  "2026-04-14": "Dr. Baba Saheb Ambedkar Jayanti",
  "2026-05-01": "Maharashtra Day",
  "2026-05-28": "Bakri Id",
  "2026-06-26": "Muharram",
  "2026-08-26": "Id-E-Milad",
  "2026-09-14": "Ganesh Chaturthi",
  "2026-10-02": "Mahatma Gandhi Jayanti",
  "2026-10-20": "Dussehra",
  "2026-11-10": "Diwali (Bali Pratipada)",
  "2026-11-24": "Guru Nanak Jayanti",
  "2026-12-25": "Christmas",
};
export const holidayOn = (iso: string) => FX_HOLIDAYS[iso] ?? "";
