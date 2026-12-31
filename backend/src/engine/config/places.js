/** Cities and states, used only to tell a "place or date" column from a real one (08 §3.5) and to skip places when looking for an employer. */
export const PLACES = new Set(`mumbai, delhi, new delhi, bengaluru, bangalore, hyderabad, ahmedabad, chennai, kolkata, surat, pune, jaipur, lucknow, kanpur, nagpur, indore, thane, bhopal, visakhapatnam, vizag,
patna, vadodara, baroda, ghaziabad, ludhiana, agra, nashik, faridabad, meerut, rajkot, varanasi, srinagar, aurangabad, dhanbad, amritsar, navi mumbai, allahabad, prayagraj, ranchi, howrah, coimbatore, jabalpur, gwalior,
vijayawada, jodhpur, madurai, raipur, kota, guwahati, chandigarh, solapur, hubli, mysuru, mysore, tiruchirappalli, trichy, bareilly, aligarh, moradabad, gurgaon, gurugram, noida, greater noida, jalandhar, bhubaneswar, salem, warangal,
guntur, dehradun, kochi, cochin, trivandrum, thiruvananthapuram, kozhikode, calicut, mangalore, mangaluru, udaipur, siliguri, jammu, jamshedpur, roorkee, vellore, manipal, pilani, mohali, panchkula, goa, panaji, puducherry, pondicherry, nellore, tirupati,
india, maharashtra, karnataka, tamil nadu, telangana, andhra pradesh, kerala, gujarat, rajasthan, punjab, haryana, uttar pradesh, madhya pradesh, bihar, jharkhand, odisha, west bengal, assam, uttarakhand, himachal pradesh, chhattisgarh, up, mp,
remote, hybrid, work from home, wfh, onsite, on-site, dubai, singapore, london, usa, uk, uae, us, new york, california, germany, canada, australia, san francisco, bay area, ncr, delhi ncr`.split(/,\s*/));

/** "Pune", "Pune, India", "Remote". */
export const isPlace = (text) => {
  const parts = text.toLowerCase().replace(/[()]/g, '').split(/\s*[,/|–-]\s*/).map((p) => p.trim()).filter(Boolean);
  return parts.length > 0 && parts.length <= 4 && parts.every((p) => PLACES.has(p));
};
