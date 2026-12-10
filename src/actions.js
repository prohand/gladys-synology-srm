// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen, registered by
// index.js with `gladys.onAction(key, ...)`. The resolved message is shown
// under the button; a thrown error shows its message instead.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'actions' });

function connectedMessage(snapshot, count) {
  const model = snapshot.router.model ? `Synology ${snapshot.router.model}` : 'Synology SRM';
  const internet = {
    true: {
      en: 'Internet up',
      fr: 'Internet connecté',
      de: 'Internet verbunden',
      es: 'Internet conectado',
    },
    false: {
      en: 'Internet down',
      fr: 'Internet coupé',
      de: 'Internet getrennt',
      es: 'Internet desconectado',
    },
    null: {
      en: 'Internet status unknown',
      fr: 'état Internet inconnu',
      de: 'Internetstatus unbekannt',
      es: 'estado de Internet desconocido',
    },
  }[String(snapshot.internet)];
  return {
    en: `Connected to ${model}: ${count} device(s) online, ${internet.en}.`,
    fr: `Connecté au ${model} : ${count} appareil(s) en ligne, ${internet.fr}.`,
    de: `Verbunden mit ${model}: ${count} Gerät(e) online, ${internet.de}.`,
    es: `Conectado a ${model}: ${count} dispositivo(s) en línea, ${internet.es}.`,
  };
}

export const ACTIONS = {
  async test_connection(_gladys, { monitor }) {
    logger.info('Action test_connection');
    const snapshot = await monitor.refresh();
    return connectedMessage(snapshot, monitor.presentClients().length);
  },
};
