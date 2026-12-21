// tira a tela de abertura quando a página termina de carregar (fica no mínimo 0,6 s, pra não piscar)
(() => {
  const el = document.getElementById('splash'); if (!el) return;
  const hide = () => setTimeout(() => el.classList.add('out'), Math.max(0, 600 - performance.now()));
  if (document.readyState === 'complete') hide(); else addEventListener('load', hide);
})();
