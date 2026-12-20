using System.Collections.Generic;
using Hazel;
using UnityEngine;

namespace EmojiMod
{
    // Regras de seguranca (para ninguem ser expulso da sala):
    //  1. As mensagens do mod so existem entre o HOST e jogadores que avisaram que tem o mod.
    //     Nunca vao de um jogador comum direto para outro jogador comum.
    //  2. Quem NAO e host so envia algo depois que o host avisou que tem o mod.
    //     Se o host nao tem o mod, o seu emoji aparece so para voce e nada e enviado.
    //  3. O host com mod repassa o emoji para os outros jogadores que tem o mod.
    //  4. Todas as mensagens sao confiaveis (nada de envio "solto") e a mao de apontar manda poucas por segundo.
    internal static class EmojiNet
    {
        private static readonly HashSet<int> _modded = new HashSet<int>();     // (host) clientes que avisaram que tem o mod
        private static readonly Dictionary<int, int> _attempts = new Dictionary<int, int>();
        private static readonly Dictionary<int, float> _nextTry = new Dictionary<int, float>();

        private static bool _hostModded;      // (cliente) o host avisou que tem o mod?
        private static int _knownHostId = -1;
        private static float _nextCheck;
        private static float _lastPointSend;

        private const int MaxHelloAttempts = 3;

        private static bool Online()
        {
            var c = AmongUsClient.Instance;
            return c != null && c.NetworkMode != NetworkModes.FreePlay;
        }

        // Chamado todo frame; so trabalha a cada 1 segundo
        public static void Tick()
        {
            if (!EmojiConfig.SyncWithOthers || !Online()) return;
            if (Time.time < _nextCheck) return;
            _nextCheck = Time.time + 1f;

            var client = AmongUsClient.Instance;
            var lp = PlayerControl.LocalPlayer;
            if (lp == null || client.allClients == null) return;

            // Se o host mudou, esquece tudo o que sabia
            if (client.HostId != _knownHostId)
            {
                _knownHostId = client.HostId;
                _hostModded = false;
                _modded.Clear();
                _attempts.Clear();
                _nextTry.Clear();
            }

            // Quem nao e host nunca inicia conversa: espera o "oi" do host
            if (!client.AmHost) return;

            // Host com mod: avisa os outros jogadores (ate 3 vezes cada) para descobrir quem tambem tem o mod
            var present = new HashSet<int>();
            for (int i = 0; i < client.allClients.Count; i++)
            {
                var cd = client.allClients[i];
                if (cd == null) continue;

                int id = cd.Id;
                present.Add(id);

                if (id == client.ClientId) continue;
                if (_modded.Contains(id)) continue;

                int tries;
                _attempts.TryGetValue(id, out tries);
                if (tries >= MaxHelloAttempts) continue;

                float next;
                if (_nextTry.TryGetValue(id, out next) && Time.time < next) continue;

                _attempts[id] = tries + 1;
                _nextTry[id] = Time.time + 4f * (tries + 1);
                SendTo(id, EmojiConfig.HelloId, lp, 1, Vector2.zero, 0);
            }

            // esquece quem saiu da sala
            _modded.RemoveWhere(id => !present.Contains(id));
            var gone = new List<int>();
            foreach (var id in _attempts.Keys)
                if (!present.Contains(id)) gone.Add(id);
            foreach (var id in gone)
            {
                _attempts.Remove(id);
                _nextTry.Remove(id);
            }
        }

        // Chegou um "oi" de alguem que tem o mod
        public static void OnHello(PlayerControl sender)
        {
            var client = AmongUsClient.Instance;
            var lp = PlayerControl.LocalPlayer;
            if (client == null || lp == null || sender == null || sender.AmOwner) return;

            int id = sender.OwnerId;

            if (client.AmHost)
            {
                _modded.Add(id);   // um cliente respondeu ao "oi": ele tem o mod
                return;
            }

            // So vale se vier do host
            if (id != client.HostId) return;

            bool first = !_hostModded;
            _hostModded = true;
            if (first)
            {
                EmojiPlugin.LogSource.LogInfo("O host tem o mod: emojis liberados para esta sala.");
                SendTo(id, EmojiConfig.HelloId, lp, 1, Vector2.zero, 0);   // responde uma unica vez, so para o host
            }
        }

        // Chegou um emoji. Se eu sou o host, repasso para os outros jogadores com o mod.
        public static void OnEmojiReceived(PlayerControl sender, byte type, Vector2 target, byte durationTenths)
        {
            var client = AmongUsClient.Instance;
            if (client == null || sender == null || sender.AmOwner) return;
            if (!client.AmHost || !EmojiConfig.SyncWithOthers || !Online()) return;

            _modded.Add(sender.OwnerId);   // quem manda emoji tem o mod

            var ids = new List<int>(_modded);
            foreach (var id in ids)
            {
                if (id == sender.OwnerId) continue;
                SendTo(id, EmojiConfig.RpcId, sender, type, target, durationTenths);
            }
        }

        public static void Clear()
        {
            _modded.Clear();
            _attempts.Clear();
            _nextTry.Clear();
            _hostModded = false;
        }

        // reliable = true: primeira mensagem de um emote. false: atualizacao da mao de apontar (limitada a poucas por segundo).
        public static void Send(EmojiType type, Vector2 target, byte durationTenths, bool reliable)
        {
            if (type == EmojiType.Apontar)
            {
                durationTenths = 15;   // as atualizacoes mantem a mao na tela dos outros por 1,5s
                if (!reliable && Time.time - _lastPointSend < 0.25f) return;
                _lastPointSend = Time.time;
            }
            SendFromLocal((byte)type, target, durationTenths);
        }

        // Avisa os outros jogadores com o mod que o emote foi cancelado
        public static void SendCancel()
        {
            SendFromLocal(EmojiConfig.CancelCode, Vector2.zero, 0);
        }

        private static void SendFromLocal(byte type, Vector2 target, byte durationTenths)
        {
            if (!EmojiConfig.SyncWithOthers || !Online()) return;

            var client = AmongUsClient.Instance;
            var lp = PlayerControl.LocalPlayer;
            if (client == null || lp == null) return;

            if (client.AmHost)
            {
                var ids = new List<int>(_modded);
                foreach (var id in ids)
                    SendTo(id, EmojiConfig.RpcId, lp, type, target, durationTenths);
            }
            else if (_hostModded)
            {
                SendTo(client.HostId, EmojiConfig.RpcId, lp, type, target, durationTenths);
            }
            // host sem mod: nao envia nada
        }

        // 'asPlayer' e o jogador a quem o emoji pertence (eu mesmo, ou quem mandou para o host repassar)
        private static void SendTo(int clientId, byte callId, PlayerControl asPlayer, byte type, Vector2 target, byte durationTenths)
        {
            var client = AmongUsClient.Instance;
            if (client == null || asPlayer == null || !Online()) return;
            if (clientId == client.ClientId) return;

            if (client.AmHost)
            {
                // o host so manda emoji para quem tem o mod (o "oi" pode ir para qualquer um)
                if (callId == EmojiConfig.RpcId && !_modded.Contains(clientId)) return;
            }
            else
            {
                // quem nao e host so fala com o host, e so se o host tem o mod
                if (clientId != client.HostId || !_hostModded) return;
            }

            try
            {
                var w = client.StartRpcImmediately(asPlayer.NetId, callId, SendOption.Reliable, clientId);
                w.Write(type);
                w.Write(target.x);
                w.Write(target.y);
                w.Write(durationTenths);
                client.FinishRpcImmediately(w);

                if (EmojiConfig.LogNetwork && !(callId == EmojiConfig.RpcId && type == (byte)EmojiType.Apontar && durationTenths == 15))
                    EmojiPlugin.LogSource.LogInfo("[rede] " + (callId == EmojiConfig.HelloId ? "oi" : "emoji " + type) + " -> cliente " + clientId);
            }
            catch (System.Exception e)
            {
                EmojiPlugin.LogSource.LogWarning("Falha ao enviar emoji: " + e.Message);
            }
        }
    }
}
