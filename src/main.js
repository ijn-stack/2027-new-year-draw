import './styles/main.css';
import { DrawController } from './core/drawController.js';
import { StorageRepository } from './core/storageRepository.js';
import { AdminPage } from './ui/adminPage.js';
import { GamePage } from './ui/gamePage.js';
import { ResultModal } from './ui/resultModal.js';

function bootstrap() {
  const gameEl = document.querySelector('#game-page');
  const adminEl = document.querySelector('#admin-page');
  const modalEl = document.querySelector('#result-modal-root');

  const storageRepo = new StorageRepository();
  const controller = new DrawController(storageRepo);

  let activeView = 'game';

  const resultModal = new ResultModal(modalEl, {
    onClose: () => controller.closeRevealModal(),
    onRetrySave: () => controller.completePendingNow(),
  });

  const adminPage = new AdminPage(adminEl, controller, {
    onBack: () => switchView('game'),
  });

  const gamePage = new GamePage(gameEl, controller, {
    onOpenAdmin: () => switchView('admin'),
  });

  function switchView(view) {
    activeView = view;
    if (view === 'admin') {
      gameEl.hidden = true;
      adminEl.hidden = false;
      window.scrollTo({ top: 0, behavior: 'auto' });
      adminPage.render(controller.getSnapshot());
    } else {
      adminEl.hidden = true;
      gameEl.hidden = false;
      window.scrollTo({ top: 0, behavior: 'auto' });
      gamePage.render(controller.getSnapshot());
    }
  }

  controller.subscribe((snapshot) => {
    if (activeView === 'game') {
      gamePage.render(snapshot);
    } else {
      adminPage.render(snapshot);
    }
    resultModal.render(snapshot);
  });

  document.addEventListener('fullscreenchange', () => {
    if (activeView === 'game') {
      gamePage.render(controller.getSnapshot());
    }
  });

  // 首次渲染
  const initialSnapshot = controller.getSnapshot();
  gamePage.render(initialSnapshot);
  resultModal.render(initialSnapshot);

  // 若刷新后检测到未完成 pendingDraw，自动重放动画至同一锁定索引
  if (initialSnapshot.state.pendingDraw) {
    setTimeout(() => {
      controller.replayPendingAnimation();
    }, 350);
  }
}

bootstrap();
