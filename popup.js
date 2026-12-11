const id = new URLSearchParams(location.search).get('id');

async function init() {
  const t = await window.api.getTodo(id);
  document.getElementById('msg').textContent = t ? t.text : '这条待办已被删除';

  const act = (action) => () => window.api.popupAction(id, action);
  document.getElementById('done').addEventListener('click', act('done'));
  document.getElementById('snooze').addEventListener('click', act('snooze'));
  document.getElementById('dismiss').addEventListener('click', act('dismiss'));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') act('dismiss')();
    if (e.key === 'Enter') act('done')();
  });
}

init();
