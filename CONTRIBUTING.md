# Contributing to PlanForge Pro

Thank you for your interest in contributing to **PlanForge Pro**!

## Development Workflow

1. Fork the repository and create a feature branch:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Ensure TypeScript compiles cleanly and all unit tests pass before submitting a PR:
   ```bash
   npm test
   npm run build
   ```

## Guidelines

- **Clean-Room Open Source Only**: All code, icons, sample files, and documentation contributed to PlanForge Pro must be original work or permissively licensed open-source material compatible with the MIT License. Do not include any proprietary third-party assets, logos, or trademarks.
- **Tests**: Add or update Vitest unit tests under `src/__tests__/` whenever modifying geometry, scale calibration, formula evaluation, PDF generation, or automation scripting logic.
- **Cross-Platform Support**: Keep all features compatible with both Windows and Linux.
