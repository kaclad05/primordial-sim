(function (global) {
  const TUTORIAL_STEPS = {
    pl: [
      {
        title: '1. Pory roku i przetrwanie',
        body: 'Każdy rok dzieli się na Wiosnę, Lato, Jesień i Zimę. Zbieraj opał (drewno) i żywność przed nadejściem mrozów oraz ustawiaj dyrektywy osady.',
      },
      {
        title: '2. Fizyka materiałów i ogień',
        body: 'Odkrycia nie są losowe — wynikają z twardości, ostrości i palności materiałów. Aby rozniecić ogień, osadnicy najpierw muszą rozetrzeć patyk na suchą hubkę (tinder), a potem użyć krzemienia.',
      },
      {
        title: '3. Dziedziczenie wiedzy i archiwa',
        body: 'Wiedza żyje w pamięci osadników. Mistrzowie przekazują receptury uczniom, a w późniejszych epokach gliniane tabliczki i zwoje chronią odkrycia przed zapomnieniem.',
      },
    ],
    en: [
      {
        title: '1. Seasons & Survival',
        body: 'Each year cycles through Spring, Summer, Autumn, and Winter. Stockpile firewood and food before winter frosts and adjust settlement directives.',
      },
      {
        title: '2. Material Physics & Fire',
        body: 'Discoveries emerge from material hardness, sharpness, and flammability. To kindle fire, villagers must first rub sticks into dry tinder before striking flint.',
      },
      {
        title: '3. Knowledge Inheritance & Archives',
        body: 'Recipes live in villagers’ memories. Elders mentor apprentices, and later clay tablets and leather scrolls preserve lore against loss.',
      },
    ],
  };

  let stepIdx = 0;

  function renderTutorialBanner(gameState) {
    const el = document.getElementById('tutorialBanner');
    if (!el || !gameState) return;
    if (localStorage.getItem('primordial_tutorial_done') === '1' || gameState.summary.year > 3) {
      el.classList.add('hidden');
      return;
    }

    const isEn = gameState.locale === 'en';
    const steps = isEn ? TUTORIAL_STEPS.en : TUTORIAL_STEPS.pl;
    const step = steps[Math.min(stepIdx, steps.length - 1)];

    el.classList.remove('hidden');
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div>
          <strong style="color:#e5b853">${step.title}</strong>
          <div style="font-size:0.82rem;margin-top:2px">${step.body}</div>
        </div>
        <div style="display:flex;gap:6px">
          <button type="button" onclick="PrimordialTutorial.nextStep()">${stepIdx < steps.length - 1 ? (isEn ? 'Next' : 'Dalej') : (isEn ? 'Got it' : 'Rozumiem')}</button>
          <button type="button" onclick="PrimordialTutorial.dismiss()">${isEn ? 'Skip' : 'Pomiń'}</button>
        </div>
      </div>
    `;
  }

  async function openEncyclopediaModal(locale) {
    const res = await fetch(`/api/encyclopedia?lang=${encodeURIComponent(locale || 'pl')}`);
    const data = await res.json();
    const isEn = data.locale === 'en';
    const modalBackdrop = document.getElementById('modalBackdrop');
    const modalBox = document.getElementById('modalBox');

    modalBox.innerHTML = `
      <h2 class="serif">${isEn ? 'Encyclopedia of Material Physics' : 'Encyklopedia Fizyki Materiałów'}</h2>
      <div style="font-size:0.84rem">
        ${data.operators.map((op) => `<div style="margin-bottom:4px"><strong>${op.name}:</strong> ${op.description}</div>`).join('')}
      </div>
      <table>
        <thead><tr><th>${isEn ? 'Material' : 'Surowiec'}</th><th>${isEn ? 'Hard' : 'Tward.'}</th><th>${isEn ? 'Sharp' : 'Ostr.'}</th><th>${isEn ? 'Flamm.' : 'Paln.'}</th><th>${isEn ? 'Edible' : 'Jadal.'}</th></tr></thead>
        <tbody>
          ${data.materials.map((m) => `
            <tr>
              <td>${m.name}</td>
              <td>${m.properties.hardness}</td>
              <td>${m.properties.sharpness}</td>
              <td>${m.properties.flammability}</td>
              <td>${m.properties.edibility}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <button class="primary" type="button" onclick="closeModal()">${isEn ? 'Close' : 'Zamknij'}</button>
    `;
    modalBackdrop.classList.remove('hidden');
  }

  global.PrimordialTutorial = {
    renderTutorialBanner,
    openEncyclopediaModal,
    nextStep() {
      if (stepIdx < 2) {
        stepIdx += 1;
      } else {
        localStorage.setItem('primordial_tutorial_done', '1');
      }
      if (global.gameState) renderTutorialBanner(global.gameState);
    },
    dismiss() {
      localStorage.setItem('primordial_tutorial_done', '1');
      const el = document.getElementById('tutorialBanner');
      if (el) el.classList.add('hidden');
    },
    reset() {
      localStorage.removeItem('primordial_tutorial_done');
      stepIdx = 0;
      if (global.gameState) renderTutorialBanner(global.gameState);
    },
  };
})(window);
