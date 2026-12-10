# Synology SRM

Connect your Synology router (SRM: RT1900ac, RT2600ac, MR2200ac, RT6600ax, WRX560…) to Gladys: know which devices are connected to your network — and so who is home —, follow the throughput of the router and the state of your Internet connection. Everything stays on your local network: no cloud, no Synology account.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Synology SRM** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

| Field                   | What to enter                                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Router address          | IP address or host name of the router, e.g. `192.168.1.1`.                                                                 |
| Port                    | `8001` in HTTPS (default), `8000` in HTTP.                                                                                 |
| Administrator account   | An SRM account with administrator rights, `admin` by default.                                                              |
| Password                | Its password.                                                                                                              |
| Use HTTPS               | On by default.                                                                                                             |
| Check the certificate   | Leave it off with the self-signed certificate SRM ships with; turn it on if you installed a certificate trusted by Gladys. |
| Refresh interval (s)    | How often the router is read: 60 s by default, 30 s minimum.                                                               |
| Disconnection delay (s) | How long a device must stay offline before Gladys considers it gone (180 s by default): phones put their Wi-Fi to sleep.   |

Save, then click **Test the connection**: the message gives the model of the router and the number of connected devices.

Good to know:

- The account must be an **administrator** of SRM, and **two-step verification must be off** for it.
- Gladys must reach the router on the chosen port: from your local network, this is the case by default.

## Devices

Open the **Discovery** tab (or click **Scan**): Gladys lists

- **the router**, with its Internet connection (on/off), its download and upload rates (Mbit/s, total traffic of the router) and the number of connected devices;
- **every device the router knows** (phones, computers, TVs…), named after the name they announce on the network, each with a **Connected** presence feature.

Add the router and the devices you want to follow, typically the phones of the household: their presence tells who is home. The other devices stay in the list without loading Gladys.

## Scenes and dashboards

**Scene triggers**

- **Device connected to the router**: a device joins the network (a phone coming home). Filter on one device; the scene receives its name, MAC address and IP address.
- **Device left the router**: a device stayed offline longer than the disconnection delay. Same filter and variables.
- **New device on the network**: the router sees a device it never saw before (a guest, an intruder…). The scene receives its name, MAC address and IP address.
- **Internet connection changed**: the Internet connection of the router goes down or comes back. Filter on the new status.

**Scene actions**

- **Read the router**: reads the router right away and gives the following actions the number of connected devices, the Internet status and the download and upload rates.
- **Check a device**: tells whether a chosen device is connected right now (`connected`), with its IP address.

**Dashboard widget**

- **Synology router**: download and upload rates, number of connected devices, the list of who is connected (Wi-Fi or wired), Internet status, processor and memory load of the router, and a **Refresh** button.

The features of the devices (presence, throughput, Internet) can also be used in the standard Gladys scene triggers and dashboard widgets.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-synology-srm/issues).
