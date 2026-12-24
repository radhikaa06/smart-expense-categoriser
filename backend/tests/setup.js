// Tests must not depend on an ML service that happens to be running.
// dotenv does not replace a variable that already exists.
process.env.ML_SERVICE_URL = '';
