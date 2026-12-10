// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): `router_overview`.
//
// The essentials of the router on one card: throughput, number of connected
// devices, Internet status, load, and who is connected right now, with a
// button to read the router again. Every value is computed from the last
// read of the monitor — the widget works even before the user created the
// router device — and the monitor nudges the widget when the list of
// connected devices or the Internet status changes.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'widgets' });

export const ROUTER_OVERVIEW_WIDGET = 'router_overview';

const ACTIONS = { REFRESH: 'refresh' };

// The card-list shows at most 8 rows in `list` display.
const MAX_LISTED = 8;

const T = {
  download: { en: 'Download', fr: 'Réception', de: 'Download', es: 'Descarga' },
  upload: { en: 'Upload', fr: 'Envoi', de: 'Upload', es: 'Subida' },
  connected: { en: 'Connected', fr: 'Connectés', de: 'Verbunden', es: 'Conectados' },
  internet: { en: 'Internet', fr: 'Internet', de: 'Internet', es: 'Internet' },
  up: { en: 'Connected', fr: 'Connecté', de: 'Verbunden', es: 'Conectado' },
  down: { en: 'Disconnected', fr: 'Déconnecté', de: 'Getrennt', es: 'Desconectado' },
  unknown: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
  cpu: { en: 'Processor', fr: 'Processeur', de: 'Prozessor', es: 'Procesador' },
  memory: { en: 'Memory', fr: 'Mémoire', de: 'Speicher', es: 'Memoria' },
  model: { en: 'Router', fr: 'Routeur', de: 'Router', es: 'Router' },
  wifi: { en: 'Wi-Fi', fr: 'Wi-Fi', de: 'WLAN', es: 'Wi-Fi' },
  wired: { en: 'Wired', fr: 'Filaire', de: 'Kabel', es: 'Cable' },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  refreshed: {
    en: 'Router read again.',
    fr: 'Routeur relu.',
    de: 'Router neu gelesen.',
    es: 'Router leído de nuevo.',
  },
  none: {
    en: 'No device connected.',
    fr: 'Aucun appareil connecté.',
    de: 'Kein Gerät verbunden.',
    es: 'Ningún dispositivo conectado.',
  },
  waiting: {
    en: 'Waiting for the first read of the router: check the configuration.',
    fr: 'En attente de la première lecture du routeur : vérifiez la configuration.',
    de: 'Warten auf die erste Abfrage des Routers: Konfiguration prüfen.',
    es: 'Esperando la primera lectura del router: compruebe la configuración.',
  },
};

const more = (count) => ({
  en: `And ${count} more device(s).`,
  fr: `Et ${count} autre(s) appareil(s).`,
  de: `Und ${count} weitere(s) Gerät(e).`,
  es: `Y ${count} dispositivo(s) más.`,
});

const rateTile = (label, value, icon) => ({
  type: 'value',
  label,
  icon,
  value: value ?? '—',
  ...(value === null ? {} : { unit: 'Mbit/s' }),
});

const percent = (value) => (value === null ? T.unknown : `${Math.round(value)} %`);

// Above 85 % the router struggles: show it.
const loadColor = (value) =>
  value === null
    ? WIDGET_COLORS.NEUTRAL
    : value >= 85
      ? WIDGET_COLORS.WARNING
      : WIDGET_COLORS.SUCCESS;

const refreshButton = {
  type: 'button',
  label: T.refresh,
  icon: 'refresh-cw',
  style: 'secondary',
  action: { key: ACTIONS.REFRESH },
};

export function buildRouterOverview(monitor) {
  const snapshot = monitor.snapshot;
  if (!snapshot) {
    return {
      ttl_seconds: 60,
      components: [{ type: 'text', variant: 'body', text: T.waiting }, refreshButton],
    };
  }
  const present = monitor.presentClients();
  const internet =
    snapshot.internet === null
      ? { value: T.unknown, color: WIDGET_COLORS.NEUTRAL }
      : snapshot.internet
        ? { value: T.up, color: WIDGET_COLORS.SUCCESS }
        : { value: T.down, color: WIDGET_COLORS.DANGER };

  const components = [
    rateTile(T.download, snapshot.downloadMbps, 'download'),
    rateTile(T.upload, snapshot.uploadMbps, 'upload'),
    { type: 'value', label: T.connected, icon: 'smartphone', value: present.length },
  ];
  if (present.length > 0) {
    components.push({
      type: 'card-list',
      display: 'list',
      items: present.slice(0, MAX_LISTED).map((client) => ({
        title: client.name,
        ...(client.ip ? { subtitle: client.ip } : {}),
        badge: client.wireless
          ? { text: T.wifi, color: WIDGET_COLORS.INFO }
          : { text: T.wired, color: WIDGET_COLORS.NEUTRAL },
      })),
    });
    if (present.length > MAX_LISTED) {
      components.push({
        type: 'text',
        variant: 'caption',
        text: more(present.length - MAX_LISTED),
      });
    }
  } else {
    components.push({ type: 'text', variant: 'caption', text: T.none });
  }
  components.push({
    type: 'status',
    items: [
      { label: T.internet, icon: 'globe', ...internet },
      {
        label: T.cpu,
        icon: 'cpu',
        value: percent(snapshot.cpuLoad),
        color: loadColor(snapshot.cpuLoad),
      },
      {
        label: T.memory,
        icon: 'database',
        value: percent(snapshot.memoryUsage),
        color: loadColor(snapshot.memoryUsage),
      },
      ...(snapshot.router.model
        ? [
            {
              label: T.model,
              icon: 'wifi',
              value: snapshot.router.model,
              color: WIDGET_COLORS.NEUTRAL,
            },
          ]
        : []),
    ],
  });
  components.push(refreshButton);
  // The throughput moves all the time: re-pull at the pace of the reads.
  return { ttl_seconds: 60, components };
}

export const WIDGETS = {
  [ROUTER_OVERVIEW_WIDGET]: {
    async get(_gladys, { monitor }) {
      logger.debug(`onWidgetGet <- ${ROUTER_OVERVIEW_WIDGET}`);
      return buildRouterOverview(monitor);
    },

    async action(_gladys, { actionKey, monitor }) {
      logger.info(`onWidgetAction <- ${ROUTER_OVERVIEW_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.REFRESH) {
        // Throws when the router cannot be reached: the toast shows why.
        await monitor.refresh();
        return T.refreshed;
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask the core to re-pull every widget now (fire-and-forget, rate-limited). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
