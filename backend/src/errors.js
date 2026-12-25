// An error whose message is safe to show to the user, with its HTTP status. The
// optional code lets the frontend react to one special case.
class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

module.exports = { HttpError };
