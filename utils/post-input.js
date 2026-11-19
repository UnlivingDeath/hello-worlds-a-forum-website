const { normalizeTag } = require('./tag-taxonomy');

function parseTags(raw) {
  const values = (Array.isArray(raw) ? raw : String(raw || '').split(','))
    .map((value) => String(value).trim())
    .filter(Boolean);
  const tags = [...new Set(values.map(normalizeTag).filter(Boolean))];
  return { tags, invalid: values.filter((value) => !normalizeTag(value)) };
}

function parsePollOptions(raw) {
  const values = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const options = values
    .map((title) => ({ title: String(title).trim(), votes: [] }))
    .filter((option) => option.title)
    .slice(0, 8);
  const valid = values.length >= 2
    && values.length <= 8
    && !!String(values[0] || '').trim()
    && !!String(values[1] || '').trim()
    && options.length >= 2;

  return { values, options, valid };
}

module.exports = { parseTags, parsePollOptions };
