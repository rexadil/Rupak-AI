/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useCallback } from 'react';
import { RupakShell } from './components/RupakShell';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  const [resetKey, setResetKey] = useState(0);

  const handleReset = useCallback(() => {
    setResetKey((prev) => prev + 1);
  }, []);

  return (
    <ErrorBoundary key={resetKey} onReset={handleReset}>
      <RupakShell />
    </ErrorBoundary>
  );
}


