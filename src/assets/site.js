// Remember the reader's language choice; the root page reads it to redirect.
for (const a of document.querySelectorAll('.lang a[data-locale]')) {
  a.addEventListener('click', () => {
    try { localStorage.setItem('jfj-lang', a.dataset.locale); } catch (e) {}
  });
}
