// The Size and density page's example drawn at a control height the reader chooses (components/visuals/
// ControlHeightExample.astro): its row of tabs sets the control height and the minimum target on the stage, as a
// product's layer sets them for its whole system; the stage declares the token set again in the page's contrast
// (lib/control-height-scope.ts). The row is defined with the stage, once the frame comes near the view.
import { followPageContrast } from './control-height-scope';
import { whenNear } from './example';

type Choice = HTMLElement & { value: string };

function setUp(frame: HTMLElement) {
  const stage = frame.querySelector<HTMLElement>('[data-example-stage][data-control-height]');
  const holder = frame.querySelector<HTMLElement>('[data-example-controls]');
  const choice = holder?.querySelector<Choice>('[data-control-height-choice]');
  if (!stage || !holder || !choice) return;
  followPageContrast(stage);
  choice.addEventListener('change', () => {
    const height = Number(choice.value);
    if (!Number.isFinite(height) || String(height) === stage.dataset.controlHeight) return;
    stage.dataset.controlHeight = String(height);
    stage.style.setProperty('--tanrei-dial-control-height', `${height}px`);
    stage.style.setProperty('--tanrei-sys-target-minimum', `${height}px`);
  });
  whenNear(frame, () => holder.removeAttribute('data-example-pending'));
}

for (const frame of document.querySelectorAll<HTMLElement>('[data-example][data-control-height-example]')) setUp(frame);
