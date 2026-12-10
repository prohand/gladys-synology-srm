# Synology SRM

Conecte su router Synology (SRM: RT1900ac, RT2600ac, MR2200ac, RT6600ax, WRX560…) a Gladys: sepa qué dispositivos están conectados a su red — y por tanto quién está en casa —, siga el caudal del router y el estado de su conexión a Internet. Todo se queda en su red local: sin nube, sin cuenta de Synology.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Synology SRM** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

| Campo                          | Qué introducir                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Dirección del router           | Dirección IP o nombre del router, por ejemplo `192.168.1.1`.                                                                        |
| Puerto                         | `8001` en HTTPS (por defecto), `8000` en HTTP.                                                                                      |
| Cuenta de administrador        | Una cuenta de SRM con derechos de administrador, `admin` por defecto.                                                               |
| Contraseña                     | Su contraseña.                                                                                                                      |
| Usar HTTPS                     | Activado por defecto.                                                                                                               |
| Comprobar el certificado       | Déjelo desactivado con el certificado autofirmado de SRM; actívelo si instaló un certificado de confianza.                          |
| Intervalo de actualización (s) | Frecuencia de lectura del router: 60 s por defecto, 30 s como mínimo.                                                               |
| Retardo de desconexión (s)     | Tiempo sin conexión antes de que Gladys considere que un dispositivo se ha ido (180 s por defecto): los móviles suspenden su Wi-Fi. |

Guarde y haga clic en **Probar la conexión**: el mensaje indica el modelo del router y el número de dispositivos conectados.

Conviene saber:

- La cuenta debe ser **administrador** de SRM, y la **verificación en dos pasos debe estar desactivada** para ella.
- Gladys debe alcanzar el router en el puerto elegido: desde su red local, es así por defecto.

## Dispositivos

Abra la pestaña **Descubrimiento** (o haga clic en **Escanear**): Gladys muestra

- **el router**, con su conexión a Internet (sí/no), sus velocidades de descarga y subida (Mbit/s, tráfico total del router) y el número de dispositivos conectados;
- **cada dispositivo que conoce el router** (móviles, ordenadores, televisores…), con el nombre que anuncia en la red y una función de presencia **Conectado**.

Añada el router y los dispositivos que quiera seguir, normalmente los móviles de la familia: su presencia indica quién está en casa. Los demás dispositivos se quedan en la lista sin cargar Gladys.

## Escenas y paneles

**Disparadores de escena**

- **Dispositivo conectado al router**: un dispositivo se une a la red (un móvil que vuelve a casa). Filtro por dispositivo; la escena recibe su nombre, su dirección MAC y su dirección IP.
- **Dispositivo desconectado del router**: un dispositivo estuvo desconectado más tiempo que el retardo de desconexión. Mismo filtro y mismas variables.
- **Nuevo dispositivo en la red**: el router ve un dispositivo que nunca había visto (un invitado, un intruso…). La escena recibe su nombre, su dirección MAC y su dirección IP.
- **Conexión a Internet cambiada**: la conexión a Internet del router se cae o vuelve. Filtro por el nuevo estado.

**Acciones de escena**

- **Leer el router**: lee el router de inmediato y pasa a las acciones siguientes el número de dispositivos conectados, el estado de Internet y las velocidades de descarga y subida.
- **Comprobar un dispositivo**: indica si un dispositivo elegido está conectado ahora mismo (`connected`), con su dirección IP.

**Widget de panel**

- **Router Synology**: velocidades de descarga y subida, número de dispositivos conectados, lista de quién está conectado (Wi-Fi o cable), estado de Internet, carga del procesador y de la memoria del router, y un botón **Actualizar**.

Las funciones de los dispositivos (presencia, caudal, Internet) también sirven en los disparadores de escena y los widgets estándar de Gladys.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-synology-srm/issues).
