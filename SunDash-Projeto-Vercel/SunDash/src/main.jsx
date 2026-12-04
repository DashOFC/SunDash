import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

function App() {
  const [area, setArea] = useState('guest');
  const [tab, setTab] = useState('Início');
  const [suggestion, setSuggestion] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [discord, setDiscord] = useState('');
  const [showLogin, setShowLogin] = useState(false);
  const [mods, setMods] = useState([
    { name: 'Nenhum mod publicado ainda', detail: 'O Host poderá publicar os primeiros mods por aqui.', version: '—' }
  ]);

  const guestTabs = ['Início', 'Mods', 'Sugestões', 'Perfil'];
  const hostTabs = ['Visão geral', 'Publicar mod', 'Sugestões', 'Solicitações'];

  function addSuggestion(e) {
    e.preventDefault();
    if (!suggestion.trim()) return;
    setSuggestions([{ id: Date.now(), text: suggestion.trim() }, ...suggestions]);
    setSuggestion('');
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="sun-mark">☀</div>
          <div><strong>Sun<span>Dash</span></strong><small>Feito por <b>Dash</b></small></div>
        </div>
        <div className="mode-label">ÁREA ATUAL</div>
        <div className="switcher">
          <button className={area === 'guest' ? 'selected' : ''} onClick={() => {setArea('guest'); setTab('Início')}}>Convidado</button>
          <button className={area === 'host' ? 'selected' : ''} onClick={() => {setArea('host'); setTab('Visão geral')}}>Host</button>
        </div>
        <div className="mode-label menu-label">MENU</div>
        {(area === 'guest' ? guestTabs : hostTabs).map(item =>
          <button key={item} className={'nav-item ' + (tab === item ? 'active' : '')} onClick={() => setTab(item)}>
            <span className="nav-dot"></span>{item}
          </button>
        )}
        <div className="sidebar-bottom"><span className="status-dot"></span> SunDash Cloud <small>Prévia</small></div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div><span className="eyebrow">SUN DASH / {area === 'guest' ? 'JOGADOR' : 'ADMINISTRAÇÃO'}</span><h1>{tab}</h1></div>
          <div className="top-actions"><span className="online"><i></i> Sistema demonstrativo</span><div className="avatar">D</div></div>
        </header>

        {area === 'guest' && tab === 'Início' && <section className="content">
          <div className="hero">
            <div className="hero-copy"><span className="pill"><i></i> SEU UNIVERSO DE MODS</span><h2>Entre no jogo.<br/><em>Do seu jeito.</em></h2>
              <p>Descubra os mods publicados pelo Host e acompanhe as novidades do SunDash.</p>
              <button className="primary" onClick={() => setTab('Mods')}>Explorar mods <b>→</b></button>
            </div>
            <div className="planet"><div className="planet-ring"></div><div className="planet-core">☀</div><span className="orbit o1"></span><span className="orbit o2"></span></div>
          </div>
          <div className="stats">
            <div className="stat-card"><span>MODS DISPONÍVEIS</span><strong>{mods.length === 1 && mods[0].name.startsWith('Nenhum') ? '0' : mods.length}</strong><small>Publicados pelo Host</small></div>
            <div className="stat-card"><span>SUGESTÕES ENVIADAS</span><strong>{suggestions.length}</strong><small>Ideias da comunidade</small></div>
            <div className="stat-card"><span>CONTA</span><strong className="stat-word">Convidado</strong><small>Entre para personalizar</small></div>
          </div>
          <div className="section-heading"><div><span className="eyebrow">COMECE POR AQUI</span><h3>Bem-vindo ao SunDash</h3></div></div>
          <div className="welcome-card"><div className="welcome-icon">✦</div><div><b>Seu espaço para jogar com mods</b><p>Faça seu cadastro, veja o catálogo e mande sugestões para o Host.</p></div><button className="secondary" onClick={() => setTab('Perfil')}>Configurar perfil</button></div>
        </section>}

        {area === 'guest' && tab === 'Mods' && <section className="content">
          <div className="section-heading"><div><span className="eyebrow">CATÁLOGO OFICIAL</span><h3>Mods publicados</h3><p className="muted">Somente mods disponibilizados pelo Host aparecem aqui.</p></div><span className="count">{mods.length} item(ns)</span></div>
          <div className="mod-grid">{mods.map((m, i) => <div className="mod-card" key={i}><div className="mod-icon">✧</div><span className="tag">SUN DASH</span><h3>{m.name}</h3><p>{m.detail}</p><div className="mod-footer"><span>Versão {m.version}</span><button className="secondary" disabled>Indisponível</button></div></div>)}</div>
        </section>}

        {area === 'guest' && tab === 'Sugestões' && <section className="content">
          <div className="section-heading"><div><span className="eyebrow">COMUNIDADE</span><h3>Envie uma ideia</h3><p className="muted">Conte ao Host qual mod ou recurso você gostaria de ver.</p></div></div>
          <form className="panel form-panel" onSubmit={addSuggestion}><label>SUA SUGESTÃO</label><textarea value={suggestion} onChange={e => setSuggestion(e.target.value)} placeholder="Escreva sua sugestão..." rows="4"/><div className="form-bottom"><small>Você poderá apagar suas próprias sugestões nesta prévia.</small><button className="primary">Enviar sugestão →</button></div></form>
          <div className="section-heading compact"><h3>Minhas sugestões</h3></div>
          {suggestions.length === 0 ? <div className="empty">Você ainda não enviou sugestões.</div> : suggestions.map(s => <div className="suggestion-row" key={s.id}><span>✦</span><p>{s.text}</p><button onClick={() => setSuggestions(suggestions.filter(x => x.id !== s.id))}>Excluir</button></div>)}
        </section>}

        {area === 'guest' && tab === 'Perfil' && <section className="content narrow">
          <div className="section-heading"><div><span className="eyebrow">SUA CONTA</span><h3>Perfil do jogador</h3><p className="muted">Configure seu nome de exibição.</p></div></div>
          <div className="panel profile-panel"><div className="profile-avatar">?</div><label>NOME DO DISCORD</label><input value={discord} onChange={e => setDiscord(e.target.value)} placeholder="Ex.: DashPlayer#0001"/><button className="primary full" onClick={() => alert('Prévia: cadastro real ainda não está conectado.')}>Salvar nome</button><div className="notice">O login oficial da Innersloth ainda não está conectado. Esta tela é apenas uma prévia visual.</div><button className="secondary full" onClick={() => setShowLogin(true)}>Conectar conta Among Us</button></div>
        </section>}

        {area === 'host' && tab === 'Visão geral' && <section className="content">
          <div className="hero host-hero"><div className="hero-copy"><span className="pill"><i></i> PAINEL DO HOST</span><h2>Controle o<br/><em>SunDash.</em></h2><p>Gerencie o catálogo e acompanhe a comunidade em um só lugar.</p></div><div className="host-symbol">⌘</div></div>
          <div className="stats"><div className="stat-card"><span>MODS NO CATÁLOGO</span><strong>{mods.length === 1 && mods[0].name.startsWith('Nenhum') ? '0' : mods.length}</strong></div><div className="stat-card"><span>SUGESTÕES PENDENTES</span><strong>{suggestions.length}</strong></div><div className="stat-card"><span>STATUS</span><strong className="stat-word">Prévia</strong></div></div>
          <div className="welcome-card"><div className="welcome-icon">⚙</div><div><b>Área administrativa demonstrativa</b><p>A proteção real do acesso do Host precisa ser implementada no servidor antes de publicar.</p></div></div>
        </section>}

        {area === 'host' && tab === 'Publicar mod' && <section className="content narrow"><div className="section-heading"><div><span className="eyebrow">CATÁLOGO</span><h3>Publicar um mod</h3><p className="muted">Formulário demonstrativo, ainda sem envio de arquivos.</p></div></div><div className="panel form-panel"><label>NOME DO MOD</label><input placeholder="Nome do mod"/><label>DESCRIÇÃO</label><textarea rows="3" placeholder="Descreva o mod..."/><label>ARQUIVO DLL</label><div className="upload-box">＋<b>Upload de DLL não conectado</b><small>O armazenamento seguro precisa ser configurado.</small></div><button className="primary full" onClick={() => alert('A publicação real será habilitada quando o backend estiver pronto.')}>Publicar mod</button></div></section>}

        {area === 'host' && tab === 'Sugestões' && <section className="content"><div className="section-heading"><div><span className="eyebrow">COMUNIDADE</span><h3>Sugestões recebidas</h3></div></div>{suggestions.length === 0 ? <div className="empty">Nenhuma sugestão recebida nesta prévia.</div> : suggestions.map(s => <div className="suggestion-row" key={s.id}><span>✦</span><p>{s.text}</p><button onClick={() => setSuggestions(suggestions.filter(x => x.id !== s.id))}>Excluir</button></div>)}</section>}

        {area === 'host' && tab === 'Solicitações' && <section className="content"><div className="section-heading"><div><span className="eyebrow">JOGADORES</span><h3>Solicitações de nome</h3><p className="muted">Pedidos de alteração aparecerão aqui quando o sistema de contas estiver conectado.</p></div></div><div className="empty">Nenhuma solicitação pendente.</div></section>}
      </main>
      {showLogin && <div className="modal-backdrop" onClick={() => setShowLogin(false)}><div className="modal" onClick={e => e.stopPropagation()}><button className="close" onClick={() => setShowLogin(false)}>×</button><span className="eyebrow">CONTA AMONG US</span><h2>Conectar conta</h2><p>O fluxo oficial de autenticação da Innersloth ainda não foi integrado. Nunca informe sua senha aqui.</p><button className="primary full" onClick={() => setShowLogin(false)}>Entendi</button></div></div>}
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
