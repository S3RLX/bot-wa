/** Error yang aman ditampilkan ke user (pesan sudah ramah, tanpa stack trace). */
export class UserError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UserError';
    this.userMessage = message;
  }
}

/** Salah format/argumen: router menampilkan kartu "Cara pakai" otomatis (usage + contoh command). */
export class UsageError extends UserError {
  constructor(message) {
    super(message);
    this.name = 'UsageError';
    this.showUsage = true;
  }
}
