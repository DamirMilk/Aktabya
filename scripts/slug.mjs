/** Title to link: "Đurđevdan Dawn" becomes "djurdjevdan-dawn". Serbian đ has no decomposition, so it is spelled out. */
export const slugOf = (title) =>
  title
    .replace(/[đĐ]/g, 'dj')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const isDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date));

export const today = () => new Date().toISOString().slice(0, 10);
