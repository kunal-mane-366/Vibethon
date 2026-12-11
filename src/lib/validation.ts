export function digitsOnly(phone: string) {
  return phone.replace(/\D/g, "");
}

export function isValidPhone(phone: string) {
  const digits = digitsOnly(phone);
  return digits.length >= 8 && digits.length <= 15;
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidName(name: string) {
  return name.trim().length >= 2 && name.trim().length <= 80;
}

export function isValidGuests(guests: number) {
  return Number.isInteger(guests) && guests >= 1 && guests <= 20;
}

export function makeReservationCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "SF-";
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}
