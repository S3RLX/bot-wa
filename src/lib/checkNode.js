// Dieksekusi pertama kali (urutan import ESM) untuk memastikan versi Node cukup.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`Dibutuhkan Node.js >= 22.13 (modul bawaan node:sqlite). Versi saat ini: ${process.version}`);
  process.exit(1);
}
