# Optick Terminal

Real-time market data terminal built with **Angular 17**. It provides a Bloomberg-style dashboard for spot indices, futures, options chains and stocks, streaming live tick data from a Spring Boot backend over STOMP/WebSocket (with a REST fallback).

## Features

- **Spot Index** widget with live LTP, change and % change
- **Futures** widget showing near/next month contracts
- **Options Chain** with strike ladder, OI, IV and live premium updates
- **Stocks Table** with sortable columns and live ticks
- **Header Bar** with market status and global controls
- STOMP over SockJS WebSocket streaming (`/ws-stomp`)
- REST API integration (`/api`) proxied in development

## Tech Stack

- Angular 17 (standalone components)
- RxJS 7
- `@stomp/rx-stomp`, `@stomp/stompjs`, `sockjs-client`
- SCSS
- TypeScript 5.4

## Project Structure

```
src/app/
├── components/
│   ├── futures-widget/
│   ├── header-bar/
│   ├── options-chain/
│   ├── spot-index/
│   └── stocks-table/
├── models/
│   └── tick-data.model.ts
├── services/
│   ├── api.service.ts
│   └── websocket.service.ts
├── app.component.*
└── app.config.ts
```

## Prerequisites

- Node.js 18+ and npm 9+
- Angular CLI 17 (`npm i -g @angular/cli@17`)
- Backend service running on `http://localhost:8080` exposing `/api` and `/ws-stomp`

## Getting Started

```bash
# Install dependencies
npm install

# Start dev server with backend proxy (http://localhost:4200)
npm start
```

The dev server uses [proxy.conf.json](proxy.conf.json) to forward `/api` and `/ws-stomp` to the backend at `http://localhost:8080`.

## Scripts

| Command          | Description                              |
| ---------------- | ---------------------------------------- |
| `npm start`      | Run dev server on port 4200              |
| `npm run build`  | Production build to `dist/`              |
| `npm run watch`  | Incremental dev build in watch mode      |
| `npm test`       | Run unit tests via Karma + Jasmine       |

## Configuration

Environment files live in `src/environments/`:

- `environment.ts` — development
- `environment.prod.ts` — production

Update API and WebSocket endpoints there for non-local deployments.

## Build

```bash
npm run build
```

Artifacts are emitted to `dist/optick-terminal/`.

## License

Private project. All rights reserved.
# Angular

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 17.3.17.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The application will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.
