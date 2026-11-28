const recipient = 'infociviswebstudio@gmail.com';

function notificationsConfigured() {
  return Boolean(process.env.BREVO_API_KEY &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.BREVO_SENDER_EMAIL || ''));
}

async function sendNotification(subject, message) {
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender: { email: process.env.BREVO_SENDER_EMAIL, name: 'Cívis Webstúdió' },
        to: [{ email: recipient }], subject, textContent: message }),
      signal: AbortSignal.timeout(5000)
    });
    if (response.status === 201) return;
    console.error('Brevo notification rejected', response.status);
    return 'A Brevo elutasította az e-mail-küldést. Ellenőrizd a feladót és a beállításokat.';
  } catch (error) {
    console.error('Brevo notification failed', error.name);
    return 'Az e-mail kézbesítési kérelmét nem sikerült visszaigazolni.';
  }
}

module.exports = { notificationsConfigured, sendNotification };
