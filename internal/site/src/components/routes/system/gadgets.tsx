// Rodney fork patch: gadgets centralizados na página do sistema.
// Aplicativos, sites expostos agrupados (canônico + aliases) e processos,
// em tempo real (poll 2s; coleta no servidor a cada ~3s).
// Dados: GET /gadgets/api/dados (serviço beszel-gadgets atrás do proxy,
// protegido pelo token do Beszel). Sem esse serviço, a seção some.
import { memo, useEffect, useState } from "react"
import { pb } from "@/lib/api"

type Site = {
	url: string
	canonical_host: string
	aliases: string[]
	hostnames: string[]
	exibe: string
	backend: string
	via: string
	auth: string
	http: number
	ms: number
	estado: string
}
type App = {
	nome: string
	identificador: string
	descricao: string
	link: string
	exposicao: string
	tipo: string
	rodando: boolean
	status: string
	cpu: number
	memoria_mb: number
	processos: number
}
type Processo = {
	pid: string
	nome: string
	cpu: number
	memoria_mb: number
	memoria_pct: number
	tempo: string
	usuario: string
	comando: string
}
type Dados = {
	atualizado: string
	sites: Site[]
	aplicativos: App[]
	processos: Processo[]
	total_processos: number
	portas_publicas: string[]
}

const POLL_MS = 2000

type Ordenacao = { campo: string; direcao: 1 | -1 }

function ordenar<T>(itens: T[], ord: Ordenacao | null): T[] {
	if (!ord) return itens
	const valor = (item: T) => (item as Record<string, unknown>)[ord.campo]
	return [...itens].sort((a, b) => {
		const va = valor(a)
		const vb = valor(b)
		if (typeof va === "number" && typeof vb === "number") return (va - vb) * ord.direcao
		if (typeof va === "boolean" && typeof vb === "boolean")
			return (Number(va) - Number(vb)) * ord.direcao
		return String(va ?? "").localeCompare(String(vb ?? ""), "pt-BR", { numeric: true }) * ord.direcao
	})
}

function ThOrdenavel({
	campo,
	rotulo,
	ord,
	setOrd,
}: {
	campo: string
	rotulo: string
	ord: Ordenacao | null
	setOrd: (o: Ordenacao) => void
}) {
	const ativo = ord?.campo === campo
	return (
		<th className="p-2 font-medium whitespace-nowrap">
			<button
				type="button"
				className="hover:text-foreground cursor-pointer"
				title={`Ordenar por ${rotulo}`}
				onClick={() =>
					setOrd({ campo, direcao: ativo && ord.direcao === 1 ? -1 : 1 })
				}
			>
				{rotulo} {ativo ? (ord.direcao === 1 ? "↑" : "↓") : "↕"}
			</button>
		</th>
	)
}

export default memo(function RodneyGadgets() {
	const [dados, setDados] = useState<Dados | null>(null)
	const [filtroApps, setFiltroApps] = useState("")
	const [filtroProcs, setFiltroProcs] = useState("")
	const [ordApps, setOrdApps] = useState<Ordenacao | null>(null)
	const [ordProcs, setOrdProcs] = useState<Ordenacao | null>(null)

	useEffect(() => {
		let vivo = true
		const atualiza = async () => {
			if (document.hidden) return
			try {
				const resp = await fetch("/gadgets/api/dados", {
					headers: { Authorization: pb.authStore.token },
				})
				if (!resp.ok) throw new Error(String(resp.status))
				const json = (await resp.json()) as Dados
				if (vivo) setDados(json)
			} catch {
				if (vivo) setDados(null)
			}
		}
		atualiza()
		const timer = setInterval(atualiza, POLL_MS)
		const onVis = () => {
			if (!document.hidden) atualiza()
		}
		document.addEventListener("visibilitychange", onVis)
		return () => {
			vivo = false
			clearInterval(timer)
			document.removeEventListener("visibilitychange", onVis)
		}
	}, [])

	if (!dados) return null

	const sites = dados.sites ?? []
	const apps = dados.aplicativos ?? []
	const procs = dados.processos ?? []
	const totalHosts = sites.reduce((n, s) => n + (s.hostnames?.length ?? 1), 0)
	const respondendo = sites.filter((s) => (s.http >= 200 && s.http < 400) || s.http === 401).length
	const appsRodando = apps.filter((a) => a.rodando).length
	const appsFiltrados = ordenar(
		apps.filter((a) => JSON.stringify(a).toLowerCase().includes(filtroApps.toLowerCase())),
		ordApps
	)
	const procsFiltrados = ordenar(
		procs.filter((p) => JSON.stringify(p).toLowerCase().includes(filtroProcs.toLowerCase())),
		ordProcs
	)

	return (
		<div className="grid gap-4">
			<section className="rounded-xl border bg-card text-card-foreground p-4">
				<h2 className="text-lg font-semibold">🌐 Sites expostos — só quem tem site</h2>
				<p className="text-xs text-muted-foreground mb-2">
					{sites.length} sites ({totalHosts} hostnames agrupados: www e domínios alternativos são aliases do
					mesmo site) · {respondendo}/{sites.length} respondendo · status ao vivo · portas públicas da VPS:{" "}
					{(dados.portas_publicas ?? []).join(", ")}
				</p>
				<div className="overflow-x-auto">
					<table className="w-full text-sm">
						<thead>
							<tr className="text-left text-muted-foreground border-b">
								<th className="p-2 font-medium">Site (link)</th>
								<th className="p-2 font-medium">O que exibe</th>
								<th className="p-2 font-medium">Quem serve</th>
								<th className="p-2 font-medium">Caminho</th>
								<th className="p-2 font-medium">Acesso</th>
								<th className="p-2 font-medium">Status ao vivo</th>
							</tr>
						</thead>
						<tbody>
							{sites.map((s) => (
								<tr key={s.canonical_host} className="border-b border-border/50 align-top">
									<td className="p-2">
										<a
											className="font-mono text-[12.5px] break-all text-teal-500 hover:underline"
											href={s.url}
											target="_blank"
											rel="noopener noreferrer"
										>
											{s.url}
										</a>
										{s.aliases?.length > 0 && (
											<div className="text-xs text-muted-foreground">
												aliases: {s.aliases.join(", ")}
											</div>
										)}
									</td>
									<td className="p-2">{s.exibe}</td>
									<td className="p-2 text-muted-foreground">{s.backend}</td>
									<td className="p-2 text-muted-foreground">{s.via}</td>
									<td className="p-2">
										<span className="inline-block rounded-full border px-2 py-0.5 text-[11px] whitespace-nowrap">
											{s.auth}
										</span>
									</td>
									<td
										className={
											"p-2 " +
											(s.http === 0
												? "text-red-400"
												: s.http >= 400
													? "text-amber-400"
													: "text-green-400")
										}
									>
										<b>{s.http === 0 ? "sem resposta" : `HTTP ${s.http}`}</b>
										<div className="text-xs text-muted-foreground">
											{s.estado} · {s.ms} ms
										</div>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>

			<section className="rounded-xl border bg-card text-card-foreground p-4">
				<h2 className="text-lg font-semibold">🚀 Aplicativos principais da VPS — todos</h2>
				<p className="text-xs text-muted-foreground mb-2">
					{appsRodando} rodando · {apps.length - appsRodando} desligados · {dados.total_processos} processos
					no total · atualizado às {dados.atualizado} (tempo real, ~2s) · clique num cabeçalho p/ ordenar
				</p>
				{/* Gráfico: top aplicativos por memória (tempo real) */}
				<div className="grid gap-1.5 my-3" aria-label="Gráfico de memória dos aplicativos">
					{[...apps]
						.filter((a) => a.rodando)
						.sort((a, b) => b.memoria_mb - a.memoria_mb)
						.slice(0, 10)
						.map((a) => {
							const max = Math.max(...apps.map((x) => x.memoria_mb), 1)
							return (
								<div key={a.identificador} className="grid items-center gap-2 text-xs" style={{ gridTemplateColumns: "170px 1fr 130px" }}>
									<div className="truncate text-right text-muted-foreground" title={a.nome}>{a.nome}</div>
									<div className="h-4 rounded bg-muted overflow-hidden">
										<div
											className="h-full rounded bg-green-500 transition-all duration-500"
											style={{ width: `${Math.max((a.memoria_mb / max) * 100, 1)}%` }}
										/>
									</div>
									<div className="whitespace-nowrap">
										<b>{a.memoria_mb} MB</b> <span className="text-muted-foreground">· CPU {a.cpu}%</span>
									</div>
								</div>
							)
						})}
					<div className="text-xs text-muted-foreground text-right">memória dos 10 maiores aplicativos rodando</div>
				</div>
				<input
					className="w-full rounded-md border bg-background px-3 py-2 my-2"
					placeholder="Filtrar aplicativo, ex.: revoa, hermes, beszel, traefik…"
					value={filtroApps}
					onChange={(e) => setFiltroApps(e.target.value)}
				/>
				<div className="overflow-x-auto">
					<table className="w-full text-sm">
						<thead>
							<tr className="text-left text-muted-foreground border-b">
								<ThOrdenavel campo="rodando" rotulo="Estado" ord={ordApps} setOrd={setOrdApps} />
								<ThOrdenavel campo="nome" rotulo="Aplicativo" ord={ordApps} setOrd={setOrdApps} />
								<ThOrdenavel campo="tipo" rotulo="Tipo" ord={ordApps} setOrd={setOrdApps} />
								<ThOrdenavel campo="cpu" rotulo="CPU %" ord={ordApps} setOrd={setOrdApps} />
								<ThOrdenavel campo="memoria_mb" rotulo="Memória" ord={ordApps} setOrd={setOrdApps} />
								<ThOrdenavel campo="processos" rotulo="Processos" ord={ordApps} setOrd={setOrdApps} />
								<ThOrdenavel campo="exposicao" rotulo="Exibe para fora" ord={ordApps} setOrd={setOrdApps} />
								<ThOrdenavel campo="identificador" rotulo="Identificador" ord={ordApps} setOrd={setOrdApps} />
							</tr>
						</thead>
						<tbody>
							{appsFiltrados.map((a) => (
								<tr
									key={a.identificador}
									className="border-b border-border/50 align-top"
									style={a.rodando ? undefined : { opacity: 0.55 }}
								>
									<td className="p-2 whitespace-nowrap">
										{a.rodando ? (
											<span className="text-green-400">● rodando</span>
										) : (
											<span className="text-red-400">○ desligado</span>
										)}
									</td>
									<td className="p-2">
										<b>
											{a.link ? (
												<a className="text-teal-500 hover:underline" href={a.link} target="_blank" rel="noopener noreferrer">
													{a.nome}
												</a>
											) : (
												a.nome
											)}
										</b>
										<div className="text-xs text-muted-foreground">{a.descricao}</div>
									</td>
									<td className="p-2 whitespace-nowrap">{a.tipo}</td>
									<td className="p-2">{a.cpu}%</td>
									<td className="p-2 whitespace-nowrap">
										{a.memoria_mb} MB
										<div className="h-1.5 w-20 rounded-full bg-muted overflow-hidden mt-1">
											<div className="h-full rounded-full bg-green-500" style={{ width: `${Math.min(a.memoria_mb / 12, 100)}%` }} />
										</div>
									</td>
									<td className="p-2">{a.processos || "—"}</td>
									<td className="p-2 text-xs">{a.exposicao}</td>
									<td className="p-2 text-xs text-muted-foreground">
										{a.identificador}
										<div>{a.status}</div>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>

			<section className="rounded-xl border bg-card text-card-foreground p-4">
				<h2 className="text-lg font-semibold">⚙️ Processos do servidor</h2>
				<p className="text-xs text-muted-foreground mb-2">
					Top {procs.length} por CPU, dentro e fora dos contêineres · {dados.total_processos} processos no
					total · clique num cabeçalho p/ ordenar
				</p>
				<input
					className="w-full rounded-md border bg-background px-3 py-2 my-2"
					placeholder="Buscar processo, ex.: hermes, next, python…"
					value={filtroProcs}
					onChange={(e) => setFiltroProcs(e.target.value)}
				/>
				<div className="overflow-x-auto">
					<table className="w-full text-sm">
						<thead>
							<tr className="text-left text-muted-foreground border-b">
								<ThOrdenavel campo="nome" rotulo="Processo" ord={ordProcs} setOrd={setOrdProcs} />
								<ThOrdenavel campo="pid" rotulo="PID" ord={ordProcs} setOrd={setOrdProcs} />
								<ThOrdenavel campo="cpu" rotulo="CPU %" ord={ordProcs} setOrd={setOrdProcs} />
								<ThOrdenavel campo="memoria_mb" rotulo="Memória" ord={ordProcs} setOrd={setOrdProcs} />
								<ThOrdenavel campo="tempo" rotulo="Tempo" ord={ordProcs} setOrd={setOrdProcs} />
								<ThOrdenavel campo="usuario" rotulo="Usuário" ord={ordProcs} setOrd={setOrdProcs} />
								<ThOrdenavel campo="comando" rotulo="Comando" ord={ordProcs} setOrd={setOrdProcs} />
							</tr>
						</thead>
						<tbody>
							{procsFiltrados.map((p) => (
								<tr key={p.pid} className="border-b border-border/50 align-top">
									<td className="p-2">
										<b>{p.nome}</b>
									</td>
									<td className="p-2">{p.pid}</td>
									<td className="p-2">{p.cpu}</td>
									<td className="p-2">
										{p.memoria_mb} MB ({p.memoria_pct}%)
									</td>
									<td className="p-2">{p.tempo}</td>
									<td className="p-2">{p.usuario}</td>
									<td className="p-2 text-xs text-muted-foreground">{p.comando}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>
		</div>
	)
})
