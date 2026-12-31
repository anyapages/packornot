// Referral links only. These pages never produce a verdict.
const pages = {
  AU: "https://www.abf.gov.au/entering-and-leaving-australia/can-you-bring-it-in",
  EG: "https://www.cairo-airport.com/en-us/Services/Passenger-Guide/Customs-Regulations",
  ET: "https://www.ecc.gov.et/",
  IE: "https://www.revenue.ie/en/customs/individuals/index.aspx",
  JP: "https://www.customs.go.jp/english/summary/passenger.htm",
  MA: "https://www.douane.gov.ma/",
  PH: "https://customs.gov.ph/guidelines-for-airport-passengers/",
  QA: "https://www.customs.gov.qa/English/About/OrganizationStructure/Pages/HIACustoms.aspx",
  SA: "https://zatca.gov.sa/",
  SG: "https://www.customs.gov.sg/at-customs/arriving-in-singapore/travellers-guide/",
  TZ: "https://www.tra.go.tz/",
  TH: "https://www.customs.go.th/",
  US: "https://www.help.cbp.gov/",
  VN: "https://www.vietnamtradeportal.gov.vn/index.php?id=796&page=3&r=site%2Fdisplay",
};
const local = { CN: "guide", IS: "island", IN: "baggage", IT: "charter", MX: "bag", ZA: "sars", TR: "mfa", AE: "government", GB: "goods", KR: "allowance" };
/** Where to send somebody whose question this desk has no rule for. A new country's file may have no customs page yet, so its own contact is given. */
export function customs({ code, sources, contact }) {
  return pages[code] || sources[local[code] || "customs"]?.url || contact.url;
}
