/**
 * Makes both database addresses from the one copied on the Neon website.
 * Accepts the plain address, or the whole `psql '...'` command.
 *
 * @param {string} text
 * @returns {{ pooled: string, direct: string }}
 */
function neonAddresses(text) {
  const found = text.match(/postgres(?:ql)?:\/\/[^\s'"]+/);
  if (!found) throw new Error('This does not look like a database address (postgresql://...)');

  const url = new URL(found[0]);
  if (!url.hostname.endsWith('.neon.tech')) throw new Error('This is not a Neon address');
  if (!url.password || /^(\*|%2A)+$/i.test(url.password)) {
    throw new Error('The password is hidden. Press "Show password" on Neon and copy again');
  }

  // A sleeping database needs a moment to wake up.
  url.searchParams.set('connect_timeout', '15');

  // ep-name-123.region... is direct, ep-name-123-pooler.region... is pooled.
  const [name, ...rest] = url.hostname.split('.');
  const base = name.replace(/-pooler$/, '');
  const withHost = (first) => {
    const copy = new URL(url);
    copy.hostname = [first, ...rest].join('.');
    return copy.toString();
  };
  return { pooled: withHost(`${base}-pooler`), direct: withHost(base) };
}

module.exports = { neonAddresses };
