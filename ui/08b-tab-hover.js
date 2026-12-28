/* KAZE · hover de pestaña con RAM real por pestaña y modo Sleep */
(function () {
  const Kaze = window.Kaze;
  Kaze.tabMemory = Kaze.tabMemory || {};
  Kaze.ui.tabHover = { id: null, showTimer: null, hideTimer: null, memoryBusy: false };

  const hoverCard = () => document.getElementById('tab-hover');
  const tabEl = (id) => document.querySelector(`.tab[data-tab-id="${id}"]`);
  const memoryFor = (id) => (Kaze.tabMemory || {})[String(id)] || null;

  function metaHtml(tab, mem) {
    if (tab.internal) {
      return `<div class="tab-hover-meta">${Kaze.icon('wind', 11)} Página interna <b>0 MB</b></div>`;
    }
    if (tab.sleeping) {
      return `<div class="tab-hover-meta is-sleep">${Kaze.icon('moon', 11)} Dormida <b>0 MB</b> · RAM liberada</div>`;
    }
    if (!mem) {
      return `<div class="tab-hover-meta">${Kaze.icon('cpu', 11)} Midiendo RAM…</div>`;
    }
    if (mem.live) {
      return `<div class="tab-hover-meta is-live">${Kaze.icon('cpu', 11)} RAM <b>${Kaze.esc(Kaze.formatBytes(mem.bytes))}</b>${mem.processes > 1 ? ' · ' + mem.processes + ' procesos' : ''}</div>`;
    }
    return `<div class="tab-hover-meta">${Kaze.icon('moon', 11)} Sin vista activa <b>0 MB</b> · se recarga al abrir</div>`;
  }

  function actionsHtml(tab, mem) {
    if (tab.internal || tab.private) return '';
    if (tab.sleeping) {
      return `<div class="tab-hover-actions"><button class="tab-hover-btn is-wake" data-tab-action="wake" type="button">${Kaze.icon('play', 12)} Reanudar</button></div>`;
    }
    if (mem && mem.live) {
      return `<div class="tab-hover-actions"><button class="tab-hover-btn is-sleep" data-tab-action="sleep" type="button">${Kaze.icon('moon', 12)} Dormir</button></div>`;
    }
    return `<div class="tab-hover-actions"><button class="tab-hover-btn is-sleep" data-tab-action="sleep" type="button" ${mem ? '' : 'disabled'}>${Kaze.icon('moon', 12)} Dormir</button></div>`;
  }

  Kaze.renderTabHover = function () {
    const card = hoverCard();
    if (!card) return;
    const id = Kaze.ui.tabHover.id;
    const tab = id != null ? Kaze.tabById(id) : null;
    if (!tab) {
      card.classList.add('hidden');
      return;
    }
    const mem = memoryFor(id);
    const mb = mem && mem.live ? Math.max(0, Number(mem.mb) || 0) : 0;
    const pct = Math.max(2, Math.min(100, (mb / 512) * 100));
    card.dataset.tabId = String(id);
    card.innerHTML = `
      <div class="tab-hover-info">
        <div class="tab-hover-title">${Kaze.esc(Kaze.tabTitle(tab))}</div>
        <div class="row" style="gap:7px">
          ${metaHtml(tab, mem)}
          ${tab.internal ? '' : `<span class="tab-hover-ram" aria-hidden="true"><i style="width:${pct.toFixed(1)}%"></i></span>`}
        </div>
      </div>
      ${actionsHtml(tab, mem)}`;
  };

  Kaze.placeTabHover = function () {
    const card = hoverCard();
    if (!card || Kaze.ui.tabHover.id == null) return;
    const el = tabEl(Kaze.ui.tabHover.id);
    if (!el) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    card.classList.remove('is-leaving');
    const rect = el.getBoundingClientRect();
    const width = card.offsetWidth || 340;
    const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2));
    card.style.left = Math.round(left) + 'px';
  };

  Kaze.requestTabMemory = function () {
    if (Kaze.ui.tabHover.memoryBusy) return Promise.resolve(null);
    Kaze.ui.tabHover.memoryBusy = true;
    return Kaze.send('tab_memory')
      .then((snap) => {
        if (snap && snap.tabs) {
          Kaze.tabMemory = snap.tabs;
          Kaze.state.tabMemory = snap;
          Kaze.renderTabHover();
        }
        return snap;
      })
      .catch(() => null)
      .finally(() => { Kaze.ui.tabHover.memoryBusy = false; });
  };

  Kaze.showTabHover = function (id) {
    const card = hoverCard();
    if (!card || !Kaze.tabById(id)) return;
    if (Kaze.ui.tabHover.hideTimer) { clearTimeout(Kaze.ui.tabHover.hideTimer); Kaze.ui.tabHover.hideTimer = null; }
    Kaze.ui.tabHover.id = Number(id);
    card.classList.remove('is-leaving');
    Kaze.renderTabHover();
    Kaze.placeTabHover();
    Kaze.requestTabMemory();
  };

  Kaze.hideTabHover = function (delay) {
    const card = hoverCard();
    if (!card) return;
    const doHide = () => {
      card.classList.add('hidden');
      card.classList.remove('is-leaving');
      Kaze.ui.tabHover.id = null;
    };
    if (Kaze.ui.tabHover.hideTimer) clearTimeout(Kaze.ui.tabHover.hideTimer);
    if (!delay) { doHide(); return; }
    Kaze.ui.tabHover.hideTimer = setTimeout(doHide, delay);
  };

  Kaze.refreshTabHover = function () {
    if (Kaze.ui.tabHover.id == null) return;
    if (!Kaze.tabById(Kaze.ui.tabHover.id)) { Kaze.hideTabHover(0); return; }
    Kaze.renderTabHover();
    Kaze.placeTabHover();
  };

  Kaze.sleepTab = async function (id) {
    const tab = Kaze.tabById(id);
    if (!tab || tab.internal) return { sleeping: false };
    const res = await Kaze.send('tab_sleep', { id: id });
    await Kaze.requestTabMemory();
    Kaze.refreshTabHover();
    return res;
  };

  Kaze.wakeTab = async function (id) {
    const res = await Kaze.send('tab_wake', { id: id });
    await Kaze.requestTabMemory();
    Kaze.refreshTabHover();
    return res;
  };

  Kaze.bindTabHover = function () {
    const tabs = document.getElementById('tabs');
    const card = hoverCard();
    if (!tabs || !card) return;
    tabs.addEventListener('mouseover', (e) => {
      const el = e.target.closest ? e.target.closest('.tab') : null;
      if (!el) return;
      const id = Number(el.getAttribute('data-tab-id'));
      if (!id) return;
      if (Kaze.ui.tabHover.id === id && !card.classList.contains('hidden')) {
        if (Kaze.ui.tabHover.hideTimer) { clearTimeout(Kaze.ui.tabHover.hideTimer); Kaze.ui.tabHover.hideTimer = null; }
        return;
      }
      if (Kaze.ui.tabHover.showTimer) clearTimeout(Kaze.ui.tabHover.showTimer);
      Kaze.ui.tabHover.showTimer = setTimeout(() => Kaze.showTabHover(id), 110);
    });
    tabs.addEventListener('mouseout', (e) => {
      const el = e.target.closest ? e.target.closest('.tab') : null;
      if (!el) return;
      const to = e.relatedTarget;
      if (to && to.closest && to.closest('.tab') === el) return;
      if (Kaze.ui.tabHover.showTimer) { clearTimeout(Kaze.ui.tabHover.showTimer); Kaze.ui.tabHover.showTimer = null; }
      Kaze.hideTabHover(260);
    });
    card.addEventListener('mouseenter', () => {
      if (Kaze.ui.tabHover.hideTimer) { clearTimeout(Kaze.ui.tabHover.hideTimer); Kaze.ui.tabHover.hideTimer = null; }
    });
    card.addEventListener('mouseleave', () => Kaze.hideTabHover(180));
    card.addEventListener('click', async (e) => {
      const btn = e.target.closest ? e.target.closest('[data-tab-action]') : null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const id = Kaze.ui.tabHover.id;
      if (id == null) return;
      const action = btn.getAttribute('data-tab-action');
      btn.disabled = true;
      try {
        if (action === 'sleep') {
          await Kaze.sleepTab(id);
          Kaze.toast('Pestaña dormida: RAM liberada, posición y vídeo recordados.', 'success');
        } else if (action === 'wake') {
          await Kaze.wakeTab(id);
          Kaze.toast('Reanudando pestaña…', 'info');
        }
      } catch (err) {
        btn.disabled = false;
        Kaze.toast(err.message || 'No se pudo completar la acción', 'error');
      }
      Kaze.renderTabHover();
    });
    window.addEventListener('resize', () => Kaze.placeTabHover());
  };
})();
