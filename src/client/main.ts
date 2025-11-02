import StartGame from './game/main';
import { IntegratedPuzzleInterface } from './game/components/IntegratedPuzzleInterface.js';
import { GlobalErrorHandler } from './game/utils/GlobalErrorHandler.js';

document.addEventListener('DOMContentLoaded', () => {
  // Initialize global error handling
  GlobalErrorHandler.initialize();

  // Check if we should load the integrated interface or the game
  const urlParams = new URLSearchParams(window.location.search);
  const mode = urlParams.get('mode');

  if (mode === 'integrated' || mode === 'puzzle') {
    // Load the integrated puzzle interface
    const container = document.getElementById('game-container');
    if (container) {
      // Clear the container and set up for the integrated interface
      container.innerHTML = '';
      container.style.width = '100%';
      container.style.height = '100vh';
      container.style.overflow = 'auto';

      // Initialize the integrated puzzle interface
      new IntegratedPuzzleInterface(container);
    }
  } else {
    // Load the default Phaser game
    StartGame('game-container');
  }
});
