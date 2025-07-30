// Phone number normalization for Indian mobile numbers
// Returns a 10-digit string if valid, else null
function normalizeIndianPhone(phone) {
    if (!phone) return null;
    let num = String(phone).replace(/\D/g, ''); // Remove non-digits
    // Recursively strip leading country codes (91, 9191, etc.)
    while (num.length > 10 && (num.startsWith('91') || num.startsWith('0'))) {
        if (num.startsWith('91')) num = num.slice(2);
        else if (num.startsWith('0')) num = num.slice(1);
        else break;
    }
    // Final validation: 10 digits, starts with 6-9
    if (/^[6-9]\d{9}$/.test(num)) return num;
    return null;
}

module.exports = { normalizeIndianPhone }; 