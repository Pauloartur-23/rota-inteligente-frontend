// Repinta o modelo do porto: troca as cores por vértice (que o deck.gl não usa) por um material por parte.
// Cores em CORES (telhado, parede, asfalto, contêineres...). Uso:
//   node scripts/pintar-porto.cjs Porto_Low_Poly.glb public/models/porto-low-poly.glb
const fs = require('fs')
const [entrada, saida] = process.argv.slice(2)
const b = fs.readFileSync(entrada)
const tamJson = b.readUInt32LE(12)
const j = JSON.parse(b.slice(20, 20 + tamJson).toString())
const inicioBin = 20 + tamJson + 8
const binOriginal = b.slice(inicioBin, inicioBin + j.buffers[0].byteLength)

const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const TAM = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }
function ler(ai) {
  const a = j.accessors[ai]
  const v = j.bufferViews[a.bufferView]
  const n = N[a.type]
  const t = TAM[a.componentType]
  const passo = v.byteStride || n * t
  const base = (v.byteOffset || 0) + (a.byteOffset || 0)
  const out = []
  for (let i = 0; i < a.count; i++) {
    const r = []
    for (let k = 0; k < n; k++) {
      const o = base + i * passo + k * t
      r.push(a.componentType === 5126 ? binOriginal.readFloatLE(o) : a.componentType === 5125 ? binOriginal.readUInt32LE(o) : a.componentType === 5123 ? binOriginal.readUInt16LE(o) : binOriginal[o])
    }
    out.push(n === 1 ? r[0] : r)
  }
  return out
}

const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => (c / 255) ** 2.2).concat(1) }
const CORES = {
  asfalto: '#55595f', concreto: '#a9a59c', amarelo: '#f2c12e', parede: '#efeee9', telhado: '#7d838b',
  silo: '#d6d9dc', siloTopo: '#9aa0a6', guindaste: '#e3a21a', base: '#5a5e64',
  c0: '#c8692b', c1: '#3c6e9f', c2: '#a8463b', c3: '#4f8656', c4: '#d9a441',
}
const materiais = Object.entries(CORES).map(([nome, h]) => ({ name: nome, pbrMetallicRoughness: { baseColorFactor: hex(h), metallicFactor: 0, roughnessFactor: 0.8 } }))
const mat = Object.fromEntries(Object.keys(CORES).map((k, i) => [k, i]))

/** Cor de cada triângulo pela parte do modelo, altura e direção da face. */
function cor(mesh, c, nY) {
  const [x, y, z] = c
  switch (mesh) {
    case 'Cais': return nY > 0.7 && y > 0.38 ? 'asfalto' : 'concreto'
    case 'Demarcacoes': return 'amarelo'
    case 'Armazem': return nY > 0.3 && y > 1.2 ? 'telhado' : 'parede'
    case 'Silos': return y > 1.5 ? 'siloTopo' : 'silo'
    case 'Conteineres': return `c${(((Math.floor(x * 1.4) + Math.floor((y - 0.41) / 0.33) * 2 + Math.floor(z * 1.2)) % 5) + 5) % 5}`
    case 'Guindaste': return y < 0.62 ? 'base' : 'guindaste'
    default: return 'concreto'
  }
}

const novosIndices = [] // pedaços de bytes a anexar no fim do binário
let fim = binOriginal.length
const alinhar = () => { const p = (4 - (fim % 4)) % 4; if (p) { novosIndices.push(Buffer.alloc(p)); fim += p } }
for (const mesh of j.meshes) {
  const novas = []
  for (const p of mesh.primitives) {
    const pos = ler(p.attributes.POSITION)
    const nor = ler(p.attributes.NORMAL)
    const idx = p.indices !== undefined ? ler(p.indices) : pos.map((_, i) => i)
    const grupos = new Map()
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b2, c2] = [idx[t], idx[t + 1], idx[t + 2]]
      const centro = [0, 1, 2].map((k) => (pos[a][k] + pos[b2][k] + pos[c2][k]) / 3)
      const nY = (nor[a][1] + nor[b2][1] + nor[c2][1]) / 3
      const k = cor(mesh.name, centro, nY)
      if (!grupos.has(k)) grupos.set(k, [])
      grupos.get(k).push(a, b2, c2)
    }
    const { COLOR_0, ...atributos } = p.attributes // sem as cores por vértice
    for (const [k, lista] of grupos) {
      alinhar()
      const buf = Buffer.alloc(lista.length * 4)
      lista.forEach((v, i) => buf.writeUInt32LE(v, i * 4))
      j.bufferViews.push({ buffer: 0, byteOffset: fim, byteLength: buf.length, target: 34963 })
      j.accessors.push({ bufferView: j.bufferViews.length - 1, componentType: 5125, count: lista.length, type: 'SCALAR' })
      novosIndices.push(buf)
      fim += buf.length
      novas.push({ attributes: atributos, indices: j.accessors.length - 1, material: mat[k], mode: p.mode ?? 4 })
    }
  }
  mesh.primitives = novas
  console.log(mesh.name, novas.length, 'partes:', novas.map((n) => Object.keys(CORES)[n.material]).join(', '))
}
j.materials = materiais
alinhar()
const bin = Buffer.concat([binOriginal, ...novosIndices])
j.buffers[0].byteLength = bin.length
let texto = JSON.stringify(j)
while (Buffer.byteLength(texto) % 4) texto += ' '
const js = Buffer.from(texto)
const out = Buffer.alloc(12 + 8 + js.length + 8 + bin.length)
out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8)
out.writeUInt32LE(js.length, 12); out.writeUInt32LE(0x4e4f534a, 16); js.copy(out, 20)
out.writeUInt32LE(bin.length, 20 + js.length); out.writeUInt32LE(0x004e4942, 24 + js.length); bin.copy(out, 28 + js.length)
fs.writeFileSync(saida, out)
console.log('salvo', saida, out.length, 'bytes')
