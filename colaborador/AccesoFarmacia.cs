// Acceso Farmacia: lanzador para las PCs de los colaboradores.
//
// Busca el servidor dBITSYS Comercial en la red y abre el sistema en una ventana propia.
// La IP del servidor puede cambiar: se busca cada vez, en este orden:
//   1. La última dirección que funcionó.
//   2. El nombre de la PC servidor (lo resuelve Windows, igual que un "ping NOMBRE-PC").
//   3. Las PCs de la misma red (solo el puerto del sistema; no abre ni usa puertos nuevos).
//   4. Si no lo encuentra, pide la dirección a mano.
// Solo acepta un servidor que responda en /api/salud como "farmacia" y con el mismo
// identificador de instalación que la primera vez (así no se conecta a otra farmacia).
//
// Se compila con el csc.exe que trae Windows (.NET Framework 4.x, C# 5): ver compilar.ps1.
// Uso:  AccesoFarmacia.exe            abre el sistema
//       AccesoFarmacia.exe /buscar    olvida la dirección guardada y busca de nuevo

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("BITSYS Connect")]
[assembly: AssemblyDescription("Abre BITSYS Comercial desde las PCs de los colaboradores")]
[assembly: AssemblyCompany("Bitsys")]
[assembly: AssemblyProduct("BITSYS Connect")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace AccesoFarmacia
{
    /// <summary>Lo que se recuerda entre una vez y otra (en %LOCALAPPDATA%\AccesoFarmacia\config.json).</summary>
    public class Config
    {
        public string Instalacion = "";
        public string Farmacia = "";
        public string Ip = "";
        public int Puerto = 3000;
        public string Equipo = "";
    }

    /// <summary>Un servidor de farmacia que respondió en la red.</summary>
    public class Servidor
    {
        public string Ip;
        public int Puerto;
        public string Instalacion;
        public string Farmacia;
        public string Equipo;

        public string Url { get { return "http://" + Ip + ":" + Puerto + "/"; } }
        public override string ToString() { return Farmacia + "   (" + Ip + ":" + Puerto + (string.IsNullOrEmpty(Equipo) ? "" : " · " + Equipo) + ")"; }
    }

    public static class Programa
    {
        /// <summary>Los mismos puertos que puede elegir el instalador del servidor (3000 primero).</summary>
        static readonly int[] PUERTOS = { 3000, 3080, 3081, 3082, 3090, 8080, 8081, 8090 };
        /// <summary>Adaptadores que no son la red de la tienda.</summary>
        static readonly Regex VIRTUALES = new Regex("VirtualBox|VMware|Hyper-V|vEthernet|WSL|Docker|Loopback|Bluetooth|TAP|TUN|VPN|Tailscale|ZeroTier|Npcap", RegexOptions.IgnoreCase);

        static readonly string Carpeta = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AccesoFarmacia");
        static readonly string ArchivoConfig = Path.Combine(Carpeta, "config.json");
        static readonly string ArchivoRegistro = Path.Combine(Carpeta, "registro.txt");

        [STAThread]
        public static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            ServicePointManager.DefaultConnectionLimit = 128;

            bool buscarDeNuevo = args.Any(a => a.Equals("/buscar", StringComparison.OrdinalIgnoreCase));
            Config config = buscarDeNuevo ? new Config() : LeerConfig();
            Registrar("Inicio. Guardado: " + (config.Ip == "" ? "(nada)" : config.Ip + ":" + config.Puerto + " " + config.Equipo));

            var ventana = new VentanaBuscando();
            var cancelar = new CancellationTokenSource();
            ventana.FormClosing += (s, e) => cancelar.Cancel();
            Servidor encontrado = null;
            List<Servidor> varios = null;

            ventana.Shown += async (s, e) =>
            {
                try
                {
                    var resultado = await Buscar(config, ventana, cancelar.Token);
                    encontrado = resultado.Count == 1 ? resultado[0] : null;
                    varios = resultado.Count > 1 ? resultado : null;
                }
                catch (OperationCanceledException) { }
                catch (Exception ex) { Registrar("Error al buscar: " + ex); }
                if (!ventana.IsDisposed) ventana.Close();
            };
            Application.Run(ventana);
            if (ventana.CanceladoPorUsuario) return; // el usuario pulsó Cancelar

            // Varias farmacias en la red (solo la primera vez): el usuario elige.
            if (varios != null) encontrado = VentanaElegir.Elegir(varios);

            // No se encontró: dirección a mano.
            while (encontrado == null)
            {
                string escrita = VentanaManual.Pedir(config);
                if (escrita == null) return;
                encontrado = ProbarDireccion(escrita, config);
            }

            config.Instalacion = encontrado.Instalacion;
            config.Farmacia = encontrado.Farmacia;
            config.Ip = encontrado.Ip;
            config.Puerto = encontrado.Puerto;
            if (!string.IsNullOrEmpty(encontrado.Equipo)) config.Equipo = encontrado.Equipo;
            GuardarConfig(config);
            Registrar("Abriendo " + encontrado.Url + " (" + encontrado.Farmacia + ")");
            AbrirSistema(encontrado.Url);
        }

        // ───────────────────────── Búsqueda ─────────────────────────

        /// <summary>Devuelve el servidor encontrado (o varios si es la primera vez y hay más de una farmacia).</summary>
        static async Task<List<Servidor>> Buscar(Config config, VentanaBuscando ventana, CancellationToken ct)
        {
            var vacio = new List<Servidor>();

            // 1) La última dirección que funcionó
            if (config.Ip != "")
            {
                ventana.Estado("Conectando con " + (config.Farmacia == "" ? "el sistema" : config.Farmacia) + "…");
                var s = await Task.Run(() => Salud(config.Ip, config.Puerto, 2500), ct);
                if (EsElNuestro(s, config)) return new List<Servidor> { s };
            }

            // 2) El nombre de la PC servidor (su IP pudo cambiar)
            if (config.Equipo != "")
            {
                ventana.Estado("Buscando la PC " + config.Equipo + "…");
                foreach (var ip in await Task.Run(() => ResolverNombre(config.Equipo), ct))
                {
                    ct.ThrowIfCancellationRequested();
                    var s = await Task.Run(() => Salud(ip, config.Puerto, 2500), ct);
                    if (EsElNuestro(s, config)) return new List<Servidor> { s };
                }
            }

            // 3) Las PCs de la misma red: primero el puerto guardado (o 3000), luego los otros del instalador
            var rangos = RangosLocales();
            Registrar("Redes a revisar: " + string.Join(", ", rangos.Select(r => r.Descripcion)));
            var puertos = new List<int> { config.Puerto };
            puertos.AddRange(PUERTOS.Where(p => p != config.Puerto));
            foreach (int puerto in puertos)
            {
                ventana.Estado("Buscando el sistema en la red" + (puerto == puertos[0] ? "" : " (puerto " + puerto + ")") + "…");
                var hallados = await RevisarRed(rangos, puerto, config, ct);
                var nuestros = hallados.Where(h => EsElNuestro(h, config)).ToList();
                if (nuestros.Count > 0) return config.Instalacion == "" ? nuestros : new List<Servidor> { nuestros[0] };
            }
            return vacio;
        }

        /// <summary>Si ya conocemos la instalación, solo vale esa; la primera vez vale cualquier farmacia.</summary>
        static bool EsElNuestro(Servidor s, Config config)
        {
            return s != null && (config.Instalacion == "" || s.Instalacion == config.Instalacion);
        }

        /// <summary>GET http://ip:puerto/api/salud. Devuelve null si no es un servidor de farmacia.</summary>
        static Servidor Salud(string ip, int puerto, int milisegundos)
        {
            try
            {
                var pedido = (HttpWebRequest)WebRequest.Create("http://" + ip + ":" + puerto + "/api/salud");
                pedido.Proxy = null; // siempre directo: un proxy del navegador o de la empresa no llega a la red local
                pedido.Timeout = milisegundos;
                pedido.ReadWriteTimeout = milisegundos;
                using (var respuesta = (HttpWebResponse)pedido.GetResponse())
                using (var lector = new StreamReader(respuesta.GetResponseStream(), Encoding.UTF8))
                {
                    var datos = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(lector.ReadToEnd());
                    if (datos == null || Texto(datos, "sistema") != "farmacia" || Texto(datos, "instalacion") == "") return null;
                    return new Servidor
                    {
                        Ip = ip,
                        Puerto = puerto,
                        Instalacion = Texto(datos, "instalacion"),
                        Farmacia = Texto(datos, "farmacia"),
                        Equipo = Texto(datos, "equipo"),
                    };
                }
            }
            catch
            {
                return null;
            }
        }

        static string Texto(Dictionary<string, object> datos, string clave)
        {
            object valor;
            return datos.TryGetValue(clave, out valor) && valor != null ? valor.ToString() : "";
        }

        /// <summary>IPv4 de un nombre de PC (como lo hace "ping NOMBRE").</summary>
        static List<string> ResolverNombre(string equipo)
        {
            var ips = new List<string>();
            foreach (string nombre in new[] { equipo, equipo + ".local" })
            {
                try
                {
                    foreach (var d in Dns.GetHostAddresses(nombre))
                        if (d.AddressFamily == AddressFamily.InterNetwork && !ips.Contains(d.ToString())) ips.Add(d.ToString());
                }
                catch { /* el nombre no se resolvió por esta vía */ }
                if (ips.Count > 0) break;
            }
            Registrar("Nombre " + equipo + " -> " + (ips.Count == 0 ? "(no encontrado)" : string.Join(", ", ips)));
            return ips;
        }

        class Rango
        {
            public uint Desde;
            public uint Hasta;
            public uint Propia;
            public string Descripcion;
        }

        /// <summary>
        /// Redes de esta PC a revisar (Wi-Fi o cable, sin adaptadores virtuales).
        /// Para no tardar ni llamar la atención, como máximo 254 direcciones por red (su /24).
        /// </summary>
        static List<Rango> RangosLocales()
        {
            var rangos = new List<Rango>();
            var interfaces = NetworkInterface.GetAllNetworkInterfaces()
                .Where(n => n.OperationalStatus == OperationalStatus.Up
                            && n.NetworkInterfaceType != NetworkInterfaceType.Loopback
                            && n.NetworkInterfaceType != NetworkInterfaceType.Tunnel
                            && !VIRTUALES.IsMatch(n.Description + " " + n.Name))
                // Primero las que tienen puerta de enlace (la red "de verdad")
                .OrderByDescending(n => n.GetIPProperties().GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork));

            foreach (var n in interfaces)
            {
                foreach (var u in n.GetIPProperties().UnicastAddresses)
                {
                    if (u.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                    string texto = u.Address.ToString();
                    if (texto.StartsWith("169.254.") || texto.StartsWith("127.") || texto.StartsWith("192.168.56.")) continue;

                    uint ip = ANumero(u.Address);
                    int prefijo = 24;
                    try
                    {
                        if (u.IPv4Mask != null) prefijo = Math.Max(24, ContarBits(ANumero(u.IPv4Mask)));
                    }
                    catch { }
                    uint mascara = prefijo >= 32 ? 0xFFFFFFFF : ~(0xFFFFFFFFu >> prefijo);
                    uint red = ip & mascara;
                    uint difusion = red | ~mascara;
                    if (difusion - red < 2) continue;
                    rangos.Add(new Rango { Desde = red + 1, Hasta = difusion - 1, Propia = ip, Descripcion = texto + "/" + prefijo + " (" + n.Name + ")" });
                }
            }
            return rangos;
        }

        /// <summary>Revisa todas las direcciones de los rangos en el puerto dado, 64 a la vez.</summary>
        static async Task<List<Servidor>> RevisarRed(List<Rango> rangos, int puerto, Config config, CancellationToken ct)
        {
            var hallados = new List<Servidor>();
            var candado = new object();
            var limite = new SemaphoreSlim(64);
            var listo = CancellationTokenSource.CreateLinkedTokenSource(ct);
            var tareas = new List<Task>();

            foreach (var r in rangos)
            {
                // Se empieza por las direcciones cercanas a la propia (los servidores suelen estar cerca).
                var direcciones = new List<uint>();
                for (uint d = r.Desde; d <= r.Hasta; d++) direcciones.Add(d);
                foreach (uint d in direcciones.OrderBy(x => x > r.Propia ? x - r.Propia : r.Propia - x))
                {
                    string ip = ATexto(d);
                    tareas.Add(Task.Run(async () =>
                    {
                        try { await limite.WaitAsync(listo.Token); }
                        catch (OperationCanceledException) { return; }
                        try
                        {
                            if (listo.IsCancellationRequested) return;
                            if (!await PuertoAbierto(ip, puerto, 500)) return;
                            var s = Salud(ip, puerto, 2500);
                            if (s == null) return;
                            lock (candado) hallados.Add(s);
                            Registrar("Encontrado: " + s);
                            // Ya conocíamos la instalación y es esta: no hace falta seguir buscando.
                            if (config.Instalacion != "" && s.Instalacion == config.Instalacion) listo.Cancel();
                        }
                        finally { limite.Release(); }
                    }));
                }
            }
            await Task.WhenAll(tareas);
            ct.ThrowIfCancellationRequested();
            // Sin repetidos (una misma PC puede aparecer por dos redes)
            return hallados.GroupBy(h => h.Instalacion).Select(g => g.First()).ToList();
        }

        static async Task<bool> PuertoAbierto(string ip, int puerto, int milisegundos)
        {
            var cliente = new TcpClient();
            try
            {
                Task conexion = cliente.ConnectAsync(ip, puerto);
                conexion.ContinueWith(t => { var ignorar = t.Exception; }, TaskContinuationOptions.OnlyOnFaulted);
                if (await Task.WhenAny(conexion, Task.Delay(milisegundos)) != conexion) return false;
                return conexion.Status == TaskStatus.RanToCompletion && cliente.Connected;
            }
            catch { return false; }
            finally { cliente.Close(); }
        }

        /// <summary>Dirección escrita a mano: "172.30.4.205", "172.30.4.205:3000" o "http://NOMBRE-PC:3000/".</summary>
        static Servidor ProbarDireccion(string escrita, Config config)
        {
            string t = escrita.Trim();
            t = Regex.Replace(t, "^https?://", "", RegexOptions.IgnoreCase);
            t = t.Split('/')[0];
            string anfitrion = t;
            int puerto = config.Puerto;
            int dosPuntos = t.LastIndexOf(':');
            if (dosPuntos > 0)
            {
                anfitrion = t.Substring(0, dosPuntos);
                int.TryParse(t.Substring(dosPuntos + 1), out puerto);
            }
            if (anfitrion == "" || puerto <= 0)
            {
                MessageBox.Show("Escribe la dirección así: 172.30.4.205:3000", "BITSYS Connect", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return null;
            }

            var ips = new List<string>();
            IPAddress directa;
            if (IPAddress.TryParse(anfitrion, out directa)) ips.Add(directa.ToString());
            else ips.AddRange(ResolverNombre(anfitrion));

            Servidor s = null;
            Cursor.Current = Cursors.WaitCursor;
            foreach (var ip in ips)
            {
                s = Salud(ip, puerto, 4000);
                if (s != null) break;
            }
            Cursor.Current = Cursors.Default;

            if (s == null)
            {
                MessageBox.Show("No se encontró el sistema de farmacia en " + escrita + ".\n\nRevisa que la PC servidor esté encendida y que esta PC esté en la misma red.",
                    "BITSYS Connect", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return null;
            }
            if (config.Instalacion != "" && s.Instalacion != config.Instalacion)
            {
                var r = MessageBox.Show("Esa dirección es de otra farmacia: \"" + s.Farmacia + "\".\n\n¿Conectarse a esa farmacia de ahora en adelante?",
                    "BITSYS Connect", MessageBoxButtons.YesNo, MessageBoxIcon.Question);
                if (r != DialogResult.Yes) return null;
            }
            return s;
        }

        // ───────────────────────── Abrir el sistema ─────────────────────────

        /// <summary>Edge en modo aplicación (ventana propia, sin barra de direcciones); si no está, Chrome; si no, el navegador predeterminado.</summary>
        static void AbrirSistema(string url)
        {
            string[] navegadores =
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe"),
            };
            foreach (var exe in navegadores)
            {
                if (!File.Exists(exe)) continue;
                try
                {
                    Process.Start(new ProcessStartInfo(exe, "--app=" + url) { UseShellExecute = false });
                    return;
                }
                catch (Exception ex) { Registrar("No se pudo abrir " + exe + ": " + ex.Message); }
            }
            Process.Start(url);
        }

        // ───────────────────────── Configuración y registro ─────────────────────────

        static Config LeerConfig()
        {
            try
            {
                if (File.Exists(ArchivoConfig))
                    return new JavaScriptSerializer().Deserialize<Config>(File.ReadAllText(ArchivoConfig, Encoding.UTF8)) ?? new Config();
            }
            catch (Exception ex) { Registrar("Configuración ilegible, se busca de nuevo: " + ex.Message); }
            return new Config();
        }

        static void GuardarConfig(Config config)
        {
            try
            {
                Directory.CreateDirectory(Carpeta);
                File.WriteAllText(ArchivoConfig, new JavaScriptSerializer().Serialize(config), new UTF8Encoding(false));
            }
            catch (Exception ex) { Registrar("No se pudo guardar la configuración: " + ex.Message); }
        }

        static readonly object CandadoRegistro = new object();

        public static void Registrar(string mensaje)
        {
            lock (CandadoRegistro)
            {
                try
                {
                    Directory.CreateDirectory(Carpeta);
                    if (File.Exists(ArchivoRegistro) && new FileInfo(ArchivoRegistro).Length > 200 * 1024) File.Delete(ArchivoRegistro);
                    File.AppendAllText(ArchivoRegistro, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + mensaje + Environment.NewLine, Encoding.UTF8);
                }
                catch { /* el registro es solo de ayuda */ }
            }
        }

        static uint ANumero(IPAddress ip)
        {
            byte[] b = ip.GetAddressBytes();
            return ((uint)b[0] << 24) | ((uint)b[1] << 16) | ((uint)b[2] << 8) | b[3];
        }

        static string ATexto(uint n)
        {
            return ((n >> 24) & 255) + "." + ((n >> 16) & 255) + "." + ((n >> 8) & 255) + "." + (n & 255);
        }

        static int ContarBits(uint n)
        {
            int c = 0;
            while (n != 0) { c += (int)(n & 1); n >>= 1; }
            return c;
        }
    }

    // ───────────────────────── Ventanas ─────────────────────────

    static class Estilo
    {
        public static readonly Color Verde = Color.FromArgb(23, 121, 77);
        public static readonly Font Fuente = new Font("Segoe UI", 9.5f);
        public static readonly Font Titulo = new Font("Segoe UI Semibold", 11f);

        public static void Preparar(Form f, string titulo, int ancho, int alto)
        {
            f.Text = titulo;
            f.Font = Fuente;
            f.FormBorderStyle = FormBorderStyle.FixedDialog;
            f.MaximizeBox = false;
            f.MinimizeBox = false;
            f.StartPosition = FormStartPosition.CenterScreen;
            f.ClientSize = new Size(ancho, alto);
            f.BackColor = Color.White;
            try { f.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
        }

        public static Button Boton(string texto, bool principal)
        {
            var b = new Button { Text = texto, AutoSize = true, MinimumSize = new Size(96, 30), FlatStyle = FlatStyle.Flat };
            if (principal)
            {
                b.BackColor = Verde;
                b.ForeColor = Color.White;
                b.FlatAppearance.BorderColor = Verde;
            }
            return b;
        }
    }

    /// <summary>"Buscando el sistema…" mientras se busca el servidor.</summary>
    class VentanaBuscando : Form
    {
        readonly Label estado;
        public bool CanceladoPorUsuario;

        public VentanaBuscando()
        {
            Estilo.Preparar(this, "BITSYS Connect", 400, 140);
            ShowInTaskbar = true;
            var titulo = new Label { Text = "BITSYS Connect", Font = Estilo.Titulo, ForeColor = Estilo.Verde, AutoSize = true, Location = new Point(20, 16) };
            estado = new Label { Text = "Buscando el sistema…", AutoSize = false, Location = new Point(20, 46), Size = new Size(360, 22) };
            var barra = new ProgressBar { Style = ProgressBarStyle.Marquee, MarqueeAnimationSpeed = 30, Location = new Point(20, 72), Size = new Size(360, 12) };
            var cancelar = Estilo.Boton("Cancelar", false);
            cancelar.Location = new Point(284, 98);
            cancelar.Click += (s, e) => { CanceladoPorUsuario = true; Close(); };
            Controls.AddRange(new Control[] { titulo, estado, barra, cancelar });
            CancelButton = cancelar;
        }

        public void Estado(string texto)
        {
            if (IsDisposed) return;
            if (InvokeRequired) BeginInvoke(new Action(() => Estado(texto)));
            else estado.Text = texto;
        }
    }

    /// <summary>La primera vez, si en la red hay más de una farmacia.</summary>
    static class VentanaElegir
    {
        public static Servidor Elegir(List<Servidor> opciones)
        {
            var f = new Form();
            Estilo.Preparar(f, "BITSYS Connect", 440, 230);
            var texto = new Label { Text = "Se encontró más de una farmacia en la red. ¿A cuál te conectas?", AutoSize = false, Location = new Point(20, 16), Size = new Size(400, 36) };
            var lista = new ListBox { Location = new Point(20, 56), Size = new Size(400, 120), IntegralHeight = false };
            foreach (var o in opciones) lista.Items.Add(o);
            lista.SelectedIndex = 0;
            var aceptar = Estilo.Boton("Conectar", true);
            aceptar.Location = new Point(220, 188);
            aceptar.DialogResult = DialogResult.OK;
            var cancelar = Estilo.Boton("Cancelar", false);
            cancelar.Location = new Point(324, 188);
            cancelar.DialogResult = DialogResult.Cancel;
            lista.DoubleClick += (s, e) => { f.DialogResult = DialogResult.OK; };
            f.Controls.AddRange(new Control[] { texto, lista, aceptar, cancelar });
            f.AcceptButton = aceptar;
            f.CancelButton = cancelar;
            return f.ShowDialog() == DialogResult.OK ? (Servidor)lista.SelectedItem : null;
        }
    }

    /// <summary>No se encontró el servidor: se pide la dirección.</summary>
    static class VentanaManual
    {
        public static string Pedir(Config config)
        {
            var f = new Form();
            Estilo.Preparar(f, "BITSYS Connect", 440, 210);
            var texto = new Label
            {
                Text = "No se encontró el sistema" + (config.Farmacia == "" ? "" : " de " + config.Farmacia) + " en la red.\n" +
                       "Revisa que la PC servidor esté encendida y que esta PC esté conectada a la misma red.\n\n" +
                       "Si tienes la dirección (te la pueden enviar desde \"Compartir acceso\"), escríbela:",
                AutoSize = false,
                Location = new Point(20, 14),
                Size = new Size(400, 92),
            };
            var campo = new TextBox { Location = new Point(20, 112), Size = new Size(400, 26), Text = config.Ip == "" ? "" : config.Ip + ":" + config.Puerto };
            var conectar = Estilo.Boton("Conectar", true);
            conectar.Location = new Point(220, 166);
            conectar.DialogResult = DialogResult.OK;
            var cancelar = Estilo.Boton("Cancelar", false);
            cancelar.Location = new Point(324, 166);
            cancelar.DialogResult = DialogResult.Cancel;
            f.Controls.AddRange(new Control[] { texto, campo, conectar, cancelar });
            f.AcceptButton = conectar;
            f.CancelButton = cancelar;
            f.Shown += (s, e) => { campo.Focus(); campo.SelectAll(); };
            return f.ShowDialog() == DialogResult.OK ? campo.Text : null;
        }
    }
}
