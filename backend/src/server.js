require('dotenv').config({ quiet: true });
const app = require('./app');

const port = process.env.PORT || 4000;

// Stop early if the secret is missing, instead of failing at the first login.
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing in backend/.env');
  process.exit(1);
}

app.listen(port, (error) => {
  if (error) {
    console.error('Server could not start:', error.message);
    process.exit(1);
  }
  console.log(`Server running on http://localhost:${port}`);
});
