export const EMPTYING_SEARCH_FIELDS = [
  { key: 'bin', label: 'BIN' },
  { key: 'applicant_name', label: 'Name' },
  { key: 'id', label: 'App. ID' },
];

export const filterApplications = (
  applications,
  { query = '', fields = [], anfOnly = false },
) => {
  const text = query.trim().replace(/^#/, '').toLowerCase();
  return applications.filter(item => {
    if (anfOnly && !item?.is_anf) {
      return false;
    }
    return (
      !text ||
      fields.some(key =>
        String(item?.[key] ?? '')
          .toLowerCase()
          .includes(text),
      )
    );
  });
};
