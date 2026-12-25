import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ExerciseProvider } from './learn/ExerciseContext';
import { LearnProvider } from './learn/LearnContext';
import { SimulationProvider } from './state/SimulationContext';
import './state/ownScenarios';
import './styles/global.css';
import './styles/components.css';
import './styles/polish.css';
import './styles/light.css';
import './styles/mobile.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SimulationProvider>
        <LearnProvider>
          <ExerciseProvider>
            <App />
          </ExerciseProvider>
        </LearnProvider>
      </SimulationProvider>
    </BrowserRouter>
  </StrictMode>,
);
