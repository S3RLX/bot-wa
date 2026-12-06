/** Error yang aman ditampilkan ke user (pesan sudah ramah, tanpa stack trace). */
export class UserError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UserError';
    this.userMessage = message;
  }
}
