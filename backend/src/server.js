require('dotenv').config({ quiet: true });
const app = require('./app');

const port = process.env.PORT || 4000;

app.listen(port, (error) => {
  if (error) {
    console.error('Server could not start:', error.message);
    process.exit(1);
  }
  console.log(`Server running on http://localhost:${port}`);
});
