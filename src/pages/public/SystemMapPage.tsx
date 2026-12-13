import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  ArrowsInSimple,
  CaretDown,
  CaretRight,
  CornersIn,
  CornersOut,
  GitBranch,
  MagnifyingGlass,
  Minus,
  Plus,
  Printer,
  X
} from '@phosphor-icons/react'
import { HeaderBar } from '../../components/layout/HeaderBar'
import { LazyNavigationMenu } from '../../components/layout/LazyNavigationMenu'
import {
  PUBLIC_BACK_LINK,
  PUBLIC_KICKER,
  PUBLIC_MAIN,
  PUBLIC_META_ROW,
  PUBLIC_PAGE_HEADER,
  PUBLIC_PAGE_SHELL
} from '../../components/public/publicStyles'
import { Button } from '../../components/ui'
import { prefetchRoute } from '../../lib/queryCache'
import {
  ALL_GROUP_IDS,
  FILTER_GROUPS,
  NODES,
  NODES_BY_ID,
  computeAllEdges,
  computeGroupSummaryEdges,
  computeMapLayout,
  findNearestNodeInDirection,
  getGroupLabel,
  getNodeFilterGroup,
  getTransitiveChain,
  resolveVisibleLabels,
  routeTraceEdges,
  type ComputedEdge,
  type FilterGroupId,
  type MapNode
} from './systemMapData'
import './SystemMapPage.css'

type TraceMode = 'direct' | 'chain'

const MIN_ZOOM = 0.5
const MAX_ZOOM = 4
const ZOOM_STEP = 0.25
// Usable area of a landscape A4 page (96dpi, 10mm margins) for printing the diagram only
const PRINT_W = 1040
const PRINT_H = 700
const STAGE_H = 'h-[72dvh] min-h-[480px] lg:h-[80dvh] lg:min-h-[680px] lg:max-h-[960px]'
const ASIDE_H = 'lg:h-[80dvh] lg:min-h-[680px] lg:max-h-[960px]'
const FIT_PADDING = 20
const MAX_AUTO_EDGE_LABELS = 6

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function isInitialPhoneViewport(): boolean {
  if (typeof window === 'undefined') return false
  return window.innerWidth < 768
}

interface NodeButtonProps {
  node: MapNode
  isActive: boolean
  isNeighbor: boolean
  isPreview: boolean
  isDimmed: boolean
  onSelect: (id: string) => void
  onHover: (id: string | null) => void
  onKeyNavigate: (id: string, key: string) => void
  registerRef: (id: string, el: HTMLButtonElement | null) => void
}

const CanvasNodeButton: React.FC<NodeButtonProps> = React.memo(
  ({
    node,
    isActive,
    isNeighbor,
    isPreview,
    isDimmed,
    onSelect,
    onHover,
    onKeyNavigate,
    registerRef
  }) => {
    const cls = [
      'sm-node',
      node.kind === 'actor' ? 'is-actor' : '',
      node.kind === 'db' ? 'is-db' : '',
      isActive ? 'is-active' : '',
      !isActive && isNeighbor ? 'is-neighbor' : '',
      !isActive && !isNeighbor && isPreview ? 'is-preview' : '',
      isDimmed ? 'is-dim' : ''
    ]
      .filter(Boolean)
      .join(' ')

    return (
      <button
        ref={(el) => registerRef(node.id, el)}
        type="button"
        className={cls}
        style={{ left: node.x, top: node.y, width: node.w, height: node.h }}
        aria-pressed={isActive}
        aria-label={`${node.label}, ${getGroupLabel(node.g)}, ${node.file}`}
        onClick={(e) => {
          e.stopPropagation()
          onSelect(node.id)
        }}
        onMouseEnter={() => onHover(node.id)}
        onMouseLeave={() => onHover(null)}
        onFocus={() => onHover(node.id)}
        onBlur={() => onHover(null)}
        onKeyDown={(e) => {
          if (
            e.key === 'ArrowUp' ||
            e.key === 'ArrowDown' ||
            e.key === 'ArrowLeft' ||
            e.key === 'ArrowRight' ||
            e.key === 'Escape'
          ) {
            e.preventDefault()
            onKeyNavigate(node.id, e.key)
          }
        }}
      >
        <span className="sm-node-title">{node.label}</span>
        <span className="sm-node-file" title={node.file}>
          {node.file}
        </span>
      </button>
    )
  }
)

CanvasNodeButton.displayName = 'CanvasNodeButton'

interface InspectorContentProps {
  selectedNode: MapNode | null
  outgoing: ComputedEdge[]
  incoming: ComputedEdge[]
  traceMode: TraceMode
  chainNodeCount: number
  onJumpToNode: (id: string) => void
  onClear: () => void
}

const InspectorContent: React.FC<InspectorContentProps> = ({
  selectedNode,
  outgoing,
  incoming,
  traceMode,
  chainNodeCount,
  onJumpToNode,
  onClear
}) => {
  if (!selectedNode) {
    return (
      <div className="space-y-3">
        <span className="font-dot text-[11px] uppercase tracking-[0.16em] text-muted block">
          Inspector
        </span>
        <p className="text-sm font-medium text-text leading-snug">
          Select any module on the diagram to trace its connections
        </p>
        <p className="text-xs text-muted leading-relaxed">
          In the default view, faint connectors summarize links between groups. Select a module to inspect every outgoing and incoming link, or hover any highlighted edge to read its label.
        </p>
        <p className="text-xs text-muted leading-relaxed">
          Click any group chip or collapsed block to expand or collapse that group individually.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span className="font-dot text-[11px] uppercase tracking-[0.16em] text-accent-bright">
              {getGroupLabel(selectedNode.g)}
            </span>
            {traceMode === 'chain' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-2 border border-border font-mono text-[10px] text-muted">
                <GitBranch size={11} weight="regular" />
                {chainNodeCount} in chain
              </span>
            )}
          </div>
          <h2 className="font-syne font-semibold text-lg text-text tracking-tight leading-snug">
            {selectedNode.label}
          </h2>
          <p className="font-mono text-[11px] text-muted break-all mt-0.5" title={selectedNode.file}>
            {selectedNode.file}
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          leftIcon={X}
          onClick={onClear}
          className="shrink-0 min-h-[36px] rounded-full px-3"
          aria-label="Clear selected module"
        >
          Clear
        </Button>
      </div>

      <p className="text-sm text-muted leading-relaxed">{selectedNode.description}</p>

      <div className="space-y-4 pt-3 border-t border-border">
        <div className="min-w-0">
          <div className="font-dot text-[11px] uppercase tracking-[0.16em] text-muted mb-2">
            Uses ({outgoing.length})
          </div>
          {outgoing.length === 0 ? (
            <p className="text-xs text-muted">No outgoing connections</p>
          ) : (
            <ul className="space-y-1.5">
              {outgoing.map((edge) => (
                <li key={edge.i}>
                  <button
                    type="button"
                    onClick={() => onJumpToNode(edge.t)}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-surface-2 hover:bg-bg border border-border hover:border-accent-bright/60 text-xs text-text transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright text-left flex flex-col gap-0.5"
                  >
                    <span className="font-medium text-text">{edge.b.label}</span>
                    <span className="font-mono text-[11px] text-muted">{edge.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0">
          <div className="font-dot text-[11px] uppercase tracking-[0.16em] text-muted mb-2">
            Used by ({incoming.length})
          </div>
          {incoming.length === 0 ? (
            <p className="text-xs text-muted">No incoming connections</p>
          ) : (
            <ul className="space-y-1.5">
              {incoming.map((edge) => (
                <li key={edge.i}>
                  <button
                    type="button"
                    onClick={() => onJumpToNode(edge.f)}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-surface-2 hover:bg-bg border border-border hover:border-accent-bright/60 text-xs text-text transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright text-left flex flex-col gap-0.5"
                  >
                    <span className="font-medium text-text">{edge.a.label}</span>
                    <span className="font-mono text-[11px] text-muted">{edge.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

export const SystemMapPage: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()

  const urlNodeId = searchParams.get('node')
  const selectedId = urlNodeId && NODES_BY_ID[urlNodeId] ? urlNodeId : null

  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState<string | null>(null)
  const [traceMode, setTraceMode] = useState<TraceMode>('direct')
  const [hiddenGroups, setHiddenGroups] = useState<Set<FilterGroupId>>(() => new Set())
  const [expandedGroups, setExpandedGroups] = useState<Set<FilterGroupId>>(() => {
    if (isInitialPhoneViewport()) {
      const initial = new Set<FilterGroupId>()
      if (selectedId && NODES_BY_ID[selectedId]) {
        initial.add(getNodeFilterGroup(NODES_BY_ID[selectedId]))
      }
      return initial
    }
    return new Set<FilterGroupId>(ALL_GROUP_IDS)
  })
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearchOpen, setIsSearchOpen] = useState(false)

  // Stage viewport measurements, zoom, and pan offset relative to centered fit
  const diagramSectionRef = useRef<HTMLElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 960, h: 620 })
  const [zoom, setZoom] = useState<number>(1)
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const gestureRef = useRef<
    | { kind: 'none' }
    | { kind: 'pan'; startX: number; startY: number; originX: number; originY: number }
    | { kind: 'pinch'; startDist: number; startZoom: number; canvasX: number; canvasY: number }
  >({ kind: 'none' })
  // True once a drag or pinch has started, so the click that follows is ignored
  const movedRef = useRef(false)

  const [openIndexGroups, setOpenIndexGroups] = useState<Set<FilterGroupId>>(
    () => new Set<FilterGroupId>(['public', 'admin'])
  )

  // Keep /system-map out of search indexes while mounted
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => {
      document.head.removeChild(meta)
    }
  }, [])

  // Ensure a deep-linked ?node= has its group visible and expanded
  useEffect(() => {
    if (!selectedId) return
    const node = NODES_BY_ID[selectedId]
    if (!node) return
    const groupId = getNodeFilterGroup(node)
    setExpandedGroups((prev) => {
      if (prev.has(groupId)) return prev
      const next = new Set(prev)
      next.add(groupId)
      return next
    })
    setHiddenGroups((prev) => {
      if (!prev.has(groupId)) return prev
      const next = new Set(prev)
      next.delete(groupId)
      return next
    })
  }, [selectedId])

  // Measure diagram stage dimensions without triggering layout shift
  useEffect(() => {
    const el = stageRef.current
    if (!el) return

    const updateSize = (w: number, h: number) => {
      if (w > 0 && h > 0) {
        setStageSize((prev) =>
          Math.abs(prev.w - w) > 1 || Math.abs(prev.h - h) > 1 ? { w, h } : prev
        )
      }
    }

    updateSize(el.clientWidth, el.clientHeight)
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateSize(entry.contentRect.width, entry.contentRect.height)
      }
    })
    ro.observe(el)
    return () => {
      ro.disconnect()
    }
  }, [])

  const allEdges = useMemo(() => computeAllEdges(), [])

  const layout = useMemo(
    () => computeMapLayout(expandedGroups, hiddenGroups),
    [expandedGroups, hiddenGroups]
  )

  const summaryEdges = useMemo(() => computeGroupSummaryEdges(layout), [layout])

  // Fit scale leaves at least FIT_PADDING (20px >= 16px) on every side
  const fitScale = useMemo(() => {
    const availW = Math.max(80, stageSize.w - FIT_PADDING * 2)
    const availH = Math.max(80, stageSize.h - FIT_PADDING * 2)
    const raw = Math.min(availW / layout.width, availH / layout.height, 1)
    return Math.max(0.18, raw)
  }, [stageSize.w, stageSize.h, layout.width, layout.height])

  const effectiveScale = fitScale * zoom
  const centeredOriginX = Math.round((stageSize.w - layout.width * effectiveScale) / 2)
  const centeredOriginY = Math.round((stageSize.h - layout.height * effectiveScale) / 2)
  const renderX = centeredOriginX + pan.x
  const renderY = centeredOriginY + pan.y
  const printScale = Math.min(PRINT_W / layout.width, PRINT_H / layout.height, 1)

  const viewRef = useRef({
    zoom,
    pan,
    fitScale,
    stageW: stageSize.w,
    stageH: stageSize.h,
    layoutW: layout.width,
    layoutH: layout.height
  })
  useLayoutEffect(() => {
    viewRef.current = {
      zoom,
      pan,
      fitScale,
      stageW: stageSize.w,
      stageH: stageSize.h,
      layoutW: layout.width,
      layoutH: layout.height
    }
  })

  const registerNodeRef = useCallback((id: string, el: HTMLButtonElement | null) => {
    nodeRefs.current[id] = el
  }, [])

  const setSelectedNodeId = useCallback(
    (id: string | null) => {
      setHoveredEdgeKey(null)
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (id && NODES_BY_ID[id]) {
            next.set('node', id)
          } else {
            next.delete('node')
          }
          return next
        },
        { replace: true }
      )
    },
    [setSearchParams]
  )

  const visibleGroupIds = useMemo(
    () => new Set(layout.groups.map((g) => g.id)),
    [layout.groups]
  )

  const visibleNodeIdSet = useMemo(
    () => new Set(layout.nodes.map((n) => n.id)),
    [layout.nodes]
  )

  // All edges whose endpoints belong to currently non-hidden groups
  const filterEligibleEdges = useMemo(
    () =>
      allEdges.filter(
        (e) =>
          visibleGroupIds.has(getNodeFilterGroup(e.a)) &&
          visibleGroupIds.has(getNodeFilterGroup(e.b))
      ),
    [allEdges, visibleGroupIds]
  )

  // Active trace (selection) and hover preview calculations
  const activeTrace = useMemo(() => {
    if (!selectedId || !visibleNodeIdSet.has(selectedId)) {
      return { nodeIds: new Set<string>(), edgeIndices: new Set<number>() }
    }
    if (traceMode === 'chain') {
      return getTransitiveChain(selectedId, filterEligibleEdges)
    }
    const nodeIds = new Set<string>([selectedId])
    const edgeIndices = new Set<number>()
    for (const e of filterEligibleEdges) {
      if (e.f === selectedId || e.t === selectedId) {
        edgeIndices.add(e.i)
        nodeIds.add(e.f)
        nodeIds.add(e.t)
      }
    }
    return { nodeIds, edgeIndices }
  }, [selectedId, traceMode, filterEligibleEdges, visibleNodeIdSet])

  const previewTrace = useMemo(() => {
    if (!hoveredId || hoveredId === selectedId || !visibleNodeIdSet.has(hoveredId)) {
      return { nodeIds: new Set<string>(), edgeIndices: new Set<number>() }
    }
    const nodeIds = new Set<string>([hoveredId])
    const edgeIndices = new Set<number>()
    for (const e of filterEligibleEdges) {
      if (e.f === hoveredId || e.t === hoveredId) {
        edgeIndices.add(e.i)
        nodeIds.add(e.f)
        nodeIds.add(e.t)
      }
    }
    return { nodeIds, edgeIndices }
  }, [hoveredId, selectedId, filterEligibleEdges, visibleNodeIdSet])

  const hasSelected = Boolean(selectedId && visibleNodeIdSet.has(selectedId))
  const hasPreview = Boolean(!hasSelected && hoveredId && visibleNodeIdSet.has(hoveredId))

  // Route only the currently active or previewed trace edges (never spaghetti all 70+ edges)
  const activeRoutedEdges = useMemo(() => {
    const indices = hasSelected
      ? activeTrace.edgeIndices
      : hasPreview
        ? previewTrace.edgeIndices
        : new Set<number>()
    return routeTraceEdges(indices, layout)
  }, [hasSelected, hasPreview, activeTrace.edgeIndices, previewTrace.edgeIndices, layout])

  // Label visibility rule:
  // - Never show all labels
  // - Always show label for hovered edge
  // - In Direct mode with selection, show direct edge labels ONLY when count <= 6
  // - In Full chain mode, show NO labels except hovered edge
  const visibleLabels = useMemo(() => {
    if (activeRoutedEdges.length === 0) return []
    if (hoveredEdgeKey) {
      const hovered = activeRoutedEdges.filter((e) => e.key === hoveredEdgeKey)
      if (hovered.length > 0) return resolveVisibleLabels(hovered, layout)
    }
    if (hasSelected && traceMode === 'direct' && activeRoutedEdges.length <= MAX_AUTO_EDGE_LABELS) {
      return resolveVisibleLabels(activeRoutedEdges, layout)
    }
    return []
  }, [activeRoutedEdges, hoveredEdgeKey, hasSelected, traceMode, layout])

  // Track which collapsed groups are connected to the active/preview trace
  const highlightedCollapsedGroups = useMemo(() => {
    const set = new Set<string>()
    for (const edge of activeRoutedEdges) {
      if (edge.fromId.startsWith('group:')) set.add(edge.fromId.slice(6))
      if (edge.toId.startsWith('group:')) set.add(edge.toId.slice(6))
    }
    return set
  }, [activeRoutedEdges])

  const selectedNode = selectedId ? NODES_BY_ID[selectedId] : null

  const { outgoingEdges, incomingEdges } = useMemo(() => {
    if (!selectedId) {
      return { outgoingEdges: [] as ComputedEdge[], incomingEdges: [] as ComputedEdge[] }
    }
    return {
      outgoingEdges: allEdges.filter((e) => e.f === selectedId),
      incomingEdges: allEdges.filter((e) => e.t === selectedId)
    }
  }, [allEdges, selectedId])

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    return NODES.filter(
      (n) =>
        n.label.toLowerCase().includes(q) ||
        n.file.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q)
    ).slice(0, 8)
  }, [searchQuery])

  const handleResetView = useCallback(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const isAllCollapsed = expandedGroups.size === 0
  const isAllExpanded = expandedGroups.size === ALL_GROUP_IDS.length

  const setOverviewMode = useCallback(() => {
    setExpandedGroups(new Set())
    setSelectedNodeId(null)
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [setSelectedNodeId])

  const setDetailMode = useCallback(() => {
    setExpandedGroups(new Set(ALL_GROUP_IDS))
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const toggleGroupExpand = useCallback(
    (groupId: FilterGroupId) => {
      setExpandedGroups((prev) => {
        const next = new Set(prev)
        if (next.has(groupId)) {
          next.delete(groupId)
          if (selectedId && NODES_BY_ID[selectedId] && getNodeFilterGroup(NODES_BY_ID[selectedId]) === groupId) {
            setSelectedNodeId(null)
          }
        } else {
          next.add(groupId)
        }
        return next
      })
      setZoom(1)
      setPan({ x: 0, y: 0 })
    },
    [selectedId, setSelectedNodeId]
  )

  const panNodeIntoView = useCallback(
    (nodeId: string) => {
      const node = layout.nodesById[nodeId]
      if (!node || zoom <= 1.01) return
      const nodeCx = (node.x + node.w / 2) * effectiveScale
      const nodeCy = (node.y + node.h / 2) * effectiveScale
      const targetPanX = stageSize.w / 2 - (centeredOriginX + nodeCx)
      const targetPanY = stageSize.h / 2 - (centeredOriginY + nodeCy)
      const maxX = Math.max(0, (layout.width * effectiveScale - stageSize.w) / 2 + FIT_PADDING)
      const maxY = Math.max(0, (layout.height * effectiveScale - stageSize.h) / 2 + FIT_PADDING)
      setPan({
        x: Math.max(-maxX, Math.min(maxX, targetPanX)),
        y: Math.max(-maxY, Math.min(maxY, targetPanY))
      })
    },
    [layout, zoom, effectiveScale, stageSize.w, stageSize.h, centeredOriginX, centeredOriginY]
  )

  const focusAndRevealNode = useCallback(
    (nodeId: string, scrollToDiagram = false) => {
      const node = NODES_BY_ID[nodeId]
      if (!node) return
      const groupId = getNodeFilterGroup(node)
      setHiddenGroups((prev) => {
        if (!prev.has(groupId)) return prev
        const next = new Set(prev)
        next.delete(groupId)
        return next
      })
      setExpandedGroups((prev) => {
        if (prev.has(groupId)) return prev
        const next = new Set(prev)
        next.add(groupId)
        return next
      })
      setSelectedNodeId(nodeId)

      if (scrollToDiagram && diagramSectionRef.current) {
        diagramSectionRef.current.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start'
        })
      }
    },
    [setSelectedNodeId]
  )

  const handleToggleSelect = useCallback(
    (id: string) => {
      setSelectedNodeId(selectedId === id ? null : id)
    },
    [selectedId, setSelectedNodeId]
  )

  const handleClearSelection = useCallback(() => {
    setSelectedNodeId(null)
  }, [setSelectedNodeId])

  const handleKeyNavigate = useCallback(
    (currentId: string, key: string) => {
      if (key === 'Escape') {
        setSelectedNodeId(null)
        return
      }
      if (
        key === 'ArrowUp' ||
        key === 'ArrowDown' ||
        key === 'ArrowLeft' ||
        key === 'ArrowRight'
      ) {
        const next = findNearestNodeInDirection(currentId, key, layout.nodes)
        if (next) {
          nodeRefs.current[next.id]?.focus()
          panNodeIntoView(next.id)
        }
      }
    },
    [layout.nodes, panNodeIntoView, setSelectedNodeId]
  )

  // Global Escape key clears search or selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isSearchOpen) {
          setIsSearchOpen(false)
        } else if (selectedId) {
          setSelectedNodeId(null)
        } else if (isFullscreen) {
          setIsFullscreen(false)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isSearchOpen, isFullscreen, selectedId, setSelectedNodeId])

  // Lock page scroll behind the full-screen diagram
  useEffect(() => {
    if (!isFullscreen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [isFullscreen])

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((v) => !v)
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const applyZoom = useCallback(
    (nextZoomRaw: number, focalClient?: { x: number; y: number }) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoomRaw.toFixed(2))))
      const el = stageRef.current
      if (!el || nextZoom <= 1.001) {
        setZoom(nextZoom)
        if (nextZoom <= 1.001) {
          setPan({ x: 0, y: 0 })
        }
        return
      }

      const rect = el.getBoundingClientRect()
      const anchorX = focalClient ? focalClient.x - rect.left : rect.width / 2
      const anchorY = focalClient ? focalClient.y - rect.top : rect.height / 2
      const oldScale = fitScale * zoom
      const newScale = fitScale * nextZoom

      const oldOriginX = (stageSize.w - layout.width * oldScale) / 2
      const oldOriginY = (stageSize.h - layout.height * oldScale) / 2
      const newOriginX = (stageSize.w - layout.width * newScale) / 2
      const newOriginY = (stageSize.h - layout.height * newScale) / 2

      const canvasX = (anchorX - (oldOriginX + pan.x)) / oldScale
      const canvasY = (anchorY - (oldOriginY + pan.y)) / oldScale
      const rawPanX = anchorX - canvasX * newScale - newOriginX
      const rawPanY = anchorY - canvasY * newScale - newOriginY

      const maxX = Math.max(0, (layout.width * newScale - stageSize.w) / 2 + FIT_PADDING)
      const maxY = Math.max(0, (layout.height * newScale - stageSize.h) / 2 + FIT_PADDING)

      setZoom(nextZoom)
      setPan({
        x: Math.max(-maxX, Math.min(maxX, rawPanX)),
        y: Math.max(-maxY, Math.min(maxY, rawPanY))
      })
    },
    [fitScale, zoom, stageSize.w, stageSize.h, layout.width, layout.height, pan.x, pan.y]
  )

  // Ctrl / Cmd + wheel zoom on stage
  useEffect(() => {
    const el = stageRef.current
    if (!el) return

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP
      applyZoom(zoom + delta, { x: e.clientX, y: e.clientY })
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
    }
  }, [applyZoom, zoom])

  const clampPanFor = (x: number, y: number, scale: number) => {
    const v = viewRef.current
    const maxX = Math.max(80, (v.layoutW * scale - v.stageW) / 2 + FIT_PADDING)
    const maxY = Math.max(80, (v.layoutH * scale - v.stageH) / 2 + FIT_PADDING)
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y))
    }
  }

  const beginPinch = () => {
    const el = stageRef.current
    const pts = [...pointersRef.current.values()]
    if (!el || pts.length < 2) return
    const rect = el.getBoundingClientRect()
    const v = viewRef.current
    const mx = (pts[0].x + pts[1].x) / 2 - rect.left
    const my = (pts[0].y + pts[1].y) / 2 - rect.top
    const scale = v.fitScale * v.zoom
    const originX = (v.stageW - v.layoutW * scale) / 2
    const originY = (v.stageH - v.layoutH * scale) / 2
    gestureRef.current = {
      kind: 'pinch',
      startDist: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
      startZoom: v.zoom,
      canvasX: (mx - (originX + v.pan.x)) / scale,
      canvasY: (my - (originY + v.pan.y)) / scale
    }
    movedRef.current = true
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const el = e.currentTarget
    if (pointersRef.current.size === 0) movedRef.current = false
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointersRef.current.size === 1) {
      gestureRef.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        originX: viewRef.current.pan.x,
        originY: viewRef.current.pan.y
      }
    } else if (pointersRef.current.size === 2) {
      for (const id of pointersRef.current.keys()) {
        try {
          el.setPointerCapture(id)
        } catch {
          // pointer may already be gone
        }
      }
      beginPinch()
      setIsPanning(true)
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = pointersRef.current.get(e.pointerId)
    if (!pt) return
    pt.x = e.clientX
    pt.y = e.clientY
    const g = gestureRef.current
    const v = viewRef.current

    if (g.kind === 'pinch' && pointersRef.current.size >= 2) {
      const el = stageRef.current
      if (!el) return
      const pts = [...pointersRef.current.values()]
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, g.startZoom * (dist / g.startDist)))
      const rect = el.getBoundingClientRect()
      const mx = (pts[0].x + pts[1].x) / 2 - rect.left
      const my = (pts[0].y + pts[1].y) / 2 - rect.top
      const newScale = v.fitScale * nextZoom
      const newOriginX = (v.stageW - v.layoutW * newScale) / 2
      const newOriginY = (v.stageH - v.layoutH * newScale) / 2
      setZoom(nextZoom)
      setPan(
        clampPanFor(mx - g.canvasX * newScale - newOriginX, my - g.canvasY * newScale - newOriginY, newScale)
      )
      return
    }

    if (g.kind === 'pan') {
      const dx = e.clientX - g.startX
      const dy = e.clientY - g.startY
      if (!movedRef.current && Math.hypot(dx, dy) > (e.pointerType === 'mouse' ? 4 : 8)) {
        movedRef.current = true
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // ignore
        }
        setIsPanning(true)
      }
      if (!movedRef.current) return
      setPan(clampPanFor(g.originX + dx, g.originY + dy, v.fitScale * v.zoom))
    }
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.delete(e.pointerId)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    const remaining = [...pointersRef.current.values()]
    if (remaining.length === 1) {
      // Pinch finished with one finger still down: continue as a pan
      gestureRef.current = {
        kind: 'pan',
        startX: remaining[0].x,
        startY: remaining[0].y,
        originX: viewRef.current.pan.x,
        originY: viewRef.current.pan.y
      }
    } else if (remaining.length === 0) {
      gestureRef.current = { kind: 'none' }
      setIsPanning(false)
      if (movedRef.current) {
        // Keep ignoring the click that follows the drag, then reset for keyboard use
        window.setTimeout(() => {
          if (pointersRef.current.size === 0) movedRef.current = false
        }, 80)
      }
    }
  }

  const handleStageClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (movedRef.current) {
      e.stopPropagation()
      e.preventDefault()
    }
  }

  const handleStageBackgroundClick = () => {
    if (selectedId) {
      setSelectedNodeId(null)
    }
  }

  const toggleGroupFilter = (groupId: FilterGroupId) => {
    setHiddenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(groupId)) {
        next.delete(groupId)
      } else {
        if (next.size >= FILTER_GROUPS.length - 1) return prev
        next.add(groupId)
      }
      return next
    })
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const toggleIndexGroup = (groupId: FilterGroupId) => {
    setOpenIndexGroups((prev) => {
      const next = new Set(prev)
      if (next.has(groupId)) {
        next.delete(groupId)
      } else {
        next.add(groupId)
      }
      return next
    })
  }

  const edgesByFilterGroup = useMemo(() => {
    const map = Object.fromEntries(
      ALL_GROUP_IDS.map((id) => [id, [] as ComputedEdge[]])
    ) as Record<FilterGroupId, ComputedEdge[]>
    for (const edge of allEdges) {
      map[getNodeFilterGroup(edge.a)].push(edge)
    }
    return map
  }, [allEdges])

  const showSummaryConnectors = !hasSelected && !hasPreview

  const zoomControls = (
    <div
      role="group"
      aria-label="Zoom and print controls"
      className="inline-flex items-center gap-1 p-1 rounded-full bg-surface-2 border border-border sm:ml-auto"
    >
      <button
        type="button"
        onClick={() => applyZoom(zoom - ZOOM_STEP)}
        disabled={zoom <= MIN_ZOOM}
        aria-label="Zoom out"
        title="Zoom out"
        className="w-11 h-11 pointer-fine:w-8 pointer-fine:h-8 rounded-full inline-flex items-center justify-center text-text hover:bg-surface disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
      >
        <Minus size={14} weight="regular" />
      </button>
      <span className="font-mono text-[11px] tabular-nums text-muted px-1 min-w-[40px] text-center select-none">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        onClick={() => applyZoom(zoom + ZOOM_STEP)}
        disabled={zoom >= MAX_ZOOM}
        aria-label="Zoom in"
        title="Zoom in"
        className="w-11 h-11 pointer-fine:w-8 pointer-fine:h-8 rounded-full inline-flex items-center justify-center text-text hover:bg-surface disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
      >
        <Plus size={14} weight="regular" />
      </button>
      <button
        type="button"
        onClick={handleResetView}
        aria-label="Fit diagram to view"
        title="Fit diagram to view"
        className="min-h-[44px] pointer-fine:min-h-[30px] px-2.5 rounded-full inline-flex items-center gap-1 text-xs font-medium text-text hover:bg-surface cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
      >
        <ArrowsInSimple size={14} weight="regular" />
        <span>Fit</span>
      </button>
      <button
        type="button"
        onClick={toggleFullscreen}
        aria-label={isFullscreen ? 'Exit full screen' : 'Full screen diagram'}
        title={isFullscreen ? 'Exit full screen' : 'Full screen diagram'}
        className="w-11 h-11 pointer-fine:w-8 pointer-fine:h-8 rounded-full inline-flex items-center justify-center text-text hover:bg-surface cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
      >
        {isFullscreen ? <CornersIn size={14} weight="regular" /> : <CornersOut size={14} weight="regular" />}
      </button>
      <span className="w-px h-4 bg-border mx-0.5" aria-hidden="true" />
      <button
        type="button"
        onClick={() => window.print()}
        aria-label="Print diagram only"
        title="Print diagram only"
        className="w-11 h-11 pointer-fine:w-8 pointer-fine:h-8 rounded-full inline-flex items-center justify-center text-text hover:bg-surface cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
      >
        <Printer size={14} weight="regular" />
      </button>
    </div>
  )


  return (
    <div className={`${PUBLIC_PAGE_SHELL} system-map-page`}>
      <HeaderBar onOpenMenu={() => setIsMenuOpen(true)} />
      <LazyNavigationMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      <main className={PUBLIC_MAIN}>
        <div className="mb-6 sm-no-print">
          <Link
            to="/"
            onMouseEnter={() => prefetchRoute('/')}
            onFocus={() => prefetchRoute('/')}
            onTouchStart={() => prefetchRoute('/')}
            className={PUBLIC_BACK_LINK}
          >
            <ArrowLeft size={14} weight="regular" />
            <span>Return Home</span>
          </Link>
        </div>

        <header className={`${PUBLIC_PAGE_HEADER} sm-no-print`}>
          <div className="min-w-0">
            <span className={PUBLIC_KICKER}>Architecture</span>
            <h1 className="font-syne font-semibold text-3xl sm:text-4xl tracking-tight text-text break-words">
              System Map
            </h1>
            <p className="text-sm text-muted mt-2 max-w-2xl">
              How Fieldr&apos;s public surfaces, owner panel, admin console, projector broadcast, data layer, Supabase services, and deployment workflows connect.
            </p>
            <p className="text-xs text-muted/85 mt-1.5 max-w-2xl">
              Last updated 13 Dec 2026. The live Supabase database is ahead of the reference SQL files in /supabase.
            </p>
          </div>
          <div className={PUBLIC_META_ROW}>
            <span>{NODES.length} modules</span>
            <span aria-hidden="true">/</span>
            <span>{allEdges.length} connections</span>
          </div>
        </header>

        {/* Non-overlay Toolbar Bar directly above the diagram */}
        <section
          aria-label="Diagram controls and filters"
          className="sm-no-print sm-toolbar p-3 sm:p-3.5 mb-4 space-y-3"
        >
          {/* Row 1: Search, Overview/Detail, Direct/Full chain, Zoom/Fit/Print */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search input */}
            <div className="relative flex-1 min-w-[200px] sm:max-w-[260px]">
              <MagnifyingGlass
                size={15}
                weight="regular"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setIsSearchOpen(true)}
                onBlur={() => {
                  window.setTimeout(() => setIsSearchOpen(false), 160)
                }}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setIsSearchOpen(true)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchMatches.length > 0) {
                    e.preventDefault()
                    focusAndRevealNode(searchMatches[0].id, false)
                    setIsSearchOpen(false)
                  }
                }}
                placeholder="Find module or file..."
                aria-label="Search system map modules"
                className="w-full min-h-[44px] pointer-fine:min-h-[36px] bg-bg border border-border rounded-full pl-9 pr-9 py-1.5 text-sm text-text placeholder:text-muted/70 focus:outline-none focus:border-accent-bright focus:ring-2 focus:ring-accent-bright/20 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setIsSearchOpen(false)
                  }}
                  aria-label="Clear search"
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 pointer-fine:w-8 pointer-fine:h-8 rounded-full inline-flex items-center justify-center text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
                >
                  <X size={14} weight="regular" />
                </button>
              )}

              {isSearchOpen && searchQuery.trim().length > 0 && (
                <div
                  role="listbox"
                  aria-label="Matching modules"
                  className="frost-strong absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-2xl border border-border shadow-lg overflow-hidden"
                >
                  {searchMatches.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-muted">
                      No modules match &ldquo;{searchQuery.trim()}&rdquo;
                    </div>
                  ) : (
                    <ul className="divide-y divide-border/70 max-h-72 overflow-y-auto">
                      {searchMatches.map((node) => (
                        <li key={node.id}>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault()
                              focusAndRevealNode(node.id, false)
                              setSearchQuery(node.label)
                              setIsSearchOpen(false)
                            }}
                            className="w-full min-h-[44px] px-3.5 py-2.5 text-left hover:bg-surface-2/80 transition-colors flex flex-col gap-0.5 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-medium text-text truncate">
                                {node.label}
                              </span>
                              <span className="font-dot text-[10px] uppercase tracking-[0.14em] text-accent-bright shrink-0">
                                {getGroupLabel(node.g)}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-muted truncate">
                              {node.file}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Overview / Detail toggle */}
            <div
              role="group"
              aria-label="Diagram detail level"
              className="inline-flex items-center p-1 rounded-full bg-surface-2 border border-border"
            >
              <button
                type="button"
                aria-pressed={isAllCollapsed}
                onClick={setOverviewMode}
                className={`min-h-[44px] pointer-fine:min-h-[30px] px-3 rounded-full text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                  isAllCollapsed
                    ? 'bg-surface text-text shadow-xs'
                    : 'text-muted hover:text-text'
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                aria-pressed={isAllExpanded}
                onClick={setDetailMode}
                className={`min-h-[44px] pointer-fine:min-h-[30px] px-3 rounded-full text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                  isAllExpanded
                    ? 'bg-surface text-text shadow-xs'
                    : 'text-muted hover:text-text'
                }`}
              >
                Detail
              </button>
            </div>

            {/* Direct vs Full chain toggle */}
            <div
              role="group"
              aria-label="Trace depth"
              className="inline-flex items-center p-1 rounded-full bg-surface-2 border border-border"
            >
              <button
                type="button"
                aria-pressed={traceMode === 'direct'}
                onClick={() => setTraceMode('direct')}
                className={`min-h-[44px] pointer-fine:min-h-[30px] px-3 rounded-full text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                  traceMode === 'direct'
                    ? 'bg-surface text-text shadow-xs'
                    : 'text-muted hover:text-text'
                }`}
              >
                Direct
              </button>
              <button
                type="button"
                aria-pressed={traceMode === 'chain'}
                onClick={() => setTraceMode('chain')}
                className={`min-h-[44px] pointer-fine:min-h-[30px] px-3 rounded-full text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                  traceMode === 'chain'
                    ? 'bg-surface text-text shadow-xs'
                    : 'text-muted hover:text-text'
                }`}
              >
                Full chain
              </button>
            </div>

            {zoomControls}
          </div>

          {/* Row 2: Group filters and compact legend */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-border/70">
            <div
              role="group"
              aria-label="Toggle module groups"
              className="flex flex-wrap items-center gap-1.5"
            >
              {FILTER_GROUPS.map((group) => {
                const isVisible = !hiddenGroups.has(group.id)
                return (
                  <button
                    key={group.id}
                    type="button"
                    aria-pressed={isVisible}
                    onClick={() => toggleGroupFilter(group.id)}
                    className={`min-h-[44px] pointer-fine:min-h-[30px] px-2.5 rounded-full text-xs font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright ${
                      isVisible
                        ? 'bg-bg border-border text-text hover:border-accent-bright/60'
                        : 'bg-transparent border-border/60 text-muted/65 line-through hover:text-text'
                    }`}
                  >
                    {group.code ? `${group.code} ` : ''}
                    {group.label}
                  </button>
                )
              })}
              {hiddenGroups.size > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHiddenGroups(new Set())
                    setZoom(1)
                    setPan({ x: 0, y: 0 })
                  }}
                  className="min-h-[44px] pointer-fine:min-h-[30px] px-2.5 text-xs font-medium text-accent-bright hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright rounded-full"
                >
                  Show all
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="sm-legend-line" aria-hidden="true" />
                <span>Reads or uses</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="sm-legend-line sm-legend-line--dashed" aria-hidden="true" />
                <span>Writes, invokes, or triggers</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="sm-legend-db" aria-hidden="true" />
                <span>Postgres tables, views &amp; RPCs</span>
              </span>
            </div>
          </div>
        </section>

        {/* Workspace: fixed-height diagram + fixed side panel on >= 1024px (lg:) so selection never shifts layout */}
        <section ref={diagramSectionRef} className="scroll-mt-24">
          <div className="flex flex-col lg:flex-row gap-4 items-stretch">
            <div
              className={`flex-1 min-w-0 sm-stage-wrap ${
                isFullscreen
                  ? 'fixed inset-0 z-40 flex flex-col gap-2 p-2 bg-bg pt-[calc(0.5rem+env(safe-area-inset-top,0px))] pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]'
                  : ''
              }`}
            >
              {isFullscreen && (
                <div className="sm-no-print flex items-center justify-between gap-2 shrink-0">
                  <span className="font-syne font-semibold text-base text-text px-2">System Map</span>
                  {zoomControls}
                </div>
              )}
              <div
                ref={stageRef}
                role="region"
                aria-label="Fieldr system architecture diagram"
                className={`sm-stage-viewport ${isFullscreen ? 'flex-1 min-h-0' : STAGE_H} ${
                  isPanning ? 'is-panning' : ''
                }`}
                style={
                  {
                    '--sm-print-scale': printScale,
                    '--sm-layout-w': `${layout.width}px`,
                    '--sm-layout-h': `${layout.height}px`
                  } as React.CSSProperties
                }
                onClickCapture={handleStageClickCapture}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onClick={handleStageBackgroundClick}
              >
                <div
                  className="sm-canvas-inner"
                  style={{
                    width: layout.width,
                    height: layout.height,
                    transform: `translate3d(${renderX}px, ${renderY}px, 0) scale(${effectiveScale})`
                  }}
                >
                  {/* Layer 1: Expanded group frames */}
                  {layout.groups
                    .filter((g) => !g.collapsed)
                    .map((group) => (
                      <div
                        key={`frame:${group.id}`}
                        className="sm-group"
                        style={{
                          left: group.x,
                          top: group.y,
                          width: group.w,
                          height: group.h
                        }}
                      />
                    ))}

                  {/* Layer 2: Orthogonal elbow connectors SVG */}
                  <svg
                    className="sm-svg-edges"
                    width={layout.width}
                    height={layout.height}
                    viewBox={`0 0 ${layout.width} ${layout.height}`}
                    aria-hidden="true"
                  >
                    <defs>
                      <marker
                        id="sm-arr-summary"
                        viewBox="0 0 10 10"
                        refX="8.5"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto"
                      >
                        <path d="M0 1.5 L9 5 L0 8.5 Z" fill="var(--sm-edge-summary)" />
                      </marker>
                      <marker
                        id="sm-arr-summary-start"
                        viewBox="0 0 10 10"
                        refX="1.5"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto"
                      >
                        <path d="M10 1.5 L1 5 L10 8.5 Z" fill="var(--sm-edge-summary)" />
                      </marker>
                      <marker
                        id="sm-arr-preview"
                        viewBox="0 0 10 10"
                        refX="8.5"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto"
                      >
                        <path d="M0 1.5 L9 5 L0 8.5 Z" fill="var(--sm-edge-preview)" />
                      </marker>
                      <marker
                        id="sm-arr-active"
                        viewBox="0 0 10 10"
                        refX="8.5"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto"
                      >
                        <path d="M0 1.5 L9 5 L0 8.5 Z" fill="var(--sm-edge-active)" />
                      </marker>
                    </defs>

                    {/* Default / Overview state: faint group-to-group summary connectors with count badge */}
                    {showSummaryConnectors &&
                      summaryEdges.map((edge) => (
                        <g key={edge.key}>
                          <path
                            d={edge.d}
                            className="sm-edge-summary"
                            markerEnd="url(#sm-arr-summary)"
                            markerStart={
                              edge.bidirectional ? 'url(#sm-arr-summary-start)' : undefined
                            }
                          />
                          <rect
                            x={edge.badgeX - 13}
                            y={edge.badgeY - 10}
                            width={26}
                            height={20}
                            rx={10}
                            className="sm-edge-summary-badge-rect"
                          />
                          <text
                            x={edge.badgeX}
                            y={edge.badgeY + 3.5}
                            textAnchor="middle"
                            className="sm-edge-summary-badge-text"
                          >
                            {edge.count}
                          </text>
                        </g>
                      ))}

                    {/* Active or previewed node trace edges */}
                    {activeRoutedEdges.map((edge) => {
                      const isHovered = hoveredEdgeKey === edge.key
                      const isMutedByHover = Boolean(hoveredEdgeKey && !isHovered)
                      const cls = [
                        'sm-edge',
                        edge.dash ? 'is-dashed' : '',
                        hasSelected ? 'is-hi' : 'is-preview',
                        isHovered ? 'is-hovered' : '',
                        isMutedByHover ? 'is-muted-by-hover' : ''
                      ]
                        .filter(Boolean)
                        .join(' ')

                      const markerEnd =
                        hasSelected || isHovered
                          ? 'url(#sm-arr-active)'
                          : 'url(#sm-arr-preview)'

                      return (
                        <g key={edge.key}>
                          <path d={edge.d} className={cls} markerEnd={markerEnd} />
                          <path
                            d={edge.d}
                            className="sm-edge-hit"
                            onMouseEnter={() => setHoveredEdgeKey(edge.key)}
                            onMouseLeave={() =>
                              setHoveredEdgeKey((prev) => (prev === edge.key ? null : prev))
                            }
                          />
                        </g>
                      )
                    })}
                  </svg>

                  {/* Layer 3: Edge labels SVG (strictly below nodes & group chips) */}
                  {visibleLabels.length > 0 && (
                    <svg
                      className="sm-svg-labels"
                      width={layout.width}
                      height={layout.height}
                      viewBox={`0 0 ${layout.width} ${layout.height}`}
                      aria-hidden="true"
                    >
                      {visibleLabels.map((lbl) => (
                        <g key={lbl.key}>
                          <rect
                            x={lbl.x - lbl.width / 2}
                            y={lbl.y - 10}
                            width={lbl.width}
                            height={20}
                            rx={6}
                            className="sm-edge-label-rect"
                          />
                          <text
                            x={lbl.x}
                            y={lbl.y + 3.5}
                            textAnchor="middle"
                            className="sm-edge-label-text"
                          >
                            {lbl.label}
                          </text>
                        </g>
                      ))}
                    </svg>
                  )}

                  {/* Layer 4: Collapsed group blocks (Overview / partial expand) */}
                  {layout.groups
                    .filter((g) => g.collapsed)
                    .map((group) => {
                      const isHighlighted = highlightedCollapsedGroups.has(group.id)
                      return (
                        <button
                          key={`collapsed:${group.id}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleGroupExpand(group.id)
                          }}
                          style={{
                            left: group.x,
                            top: group.y,
                            width: group.w,
                            height: group.h
                          }}
                          aria-expanded={false}
                          aria-label={`Expand ${group.label} group (${group.nodeCount} modules)`}
                          className={`sm-group-collapsed ${isHighlighted ? 'is-highlighted' : ''}`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2">
                              {group.code && (
                                <span className="sm-group-code">{group.code}</span>
                              )}
                              <span className="font-syne font-semibold text-base text-text">
                                {group.label}
                              </span>
                              <span className="font-mono text-xs text-muted">
                                ({group.nodeCount})
                              </span>
                            </div>
                            <p className="text-xs text-muted mt-1 line-clamp-1">{group.summary}</p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-accent-bright shrink-0">
                            <span>Expand</span>
                            <CaretRight size={14} weight="bold" aria-hidden="true" />
                          </span>
                        </button>
                      )
                    })}

                  {/* Layer 4-6: Expanded nodes */}
                  {layout.nodes.map((node) => {
                    const isActive = selectedId === node.id
                    const isNeighbor = hasSelected && !isActive && activeTrace.nodeIds.has(node.id)
                    const isPreview = previewTrace.nodeIds.has(node.id)
                    const isDimmed =
                      (hasSelected && !activeTrace.nodeIds.has(node.id) && !isPreview) ||
                      (hasPreview && !isPreview)

                    return (
                      <CanvasNodeButton
                        key={node.id}
                        node={node}
                        isActive={isActive}
                        isNeighbor={isNeighbor}
                        isPreview={isPreview}
                        isDimmed={isDimmed}
                        onSelect={handleToggleSelect}
                        onHover={setHoveredId}
                        onKeyNavigate={handleKeyNavigate}
                        registerRef={registerNodeRef}
                      />
                    )
                  })}

                  {/* Layer 8: Opaque group title chips above everything */}
                  {layout.groups
                    .filter((g) => !g.collapsed)
                    .map((group) => (
                      <button
                        key={`chip:${group.id}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleGroupExpand(group.id)
                        }}
                        style={{
                          left: group.titleChip.x,
                          top: group.titleChip.y
                        }}
                        aria-expanded={true}
                        aria-label={`Collapse ${group.label} group`}
                        title={`Collapse ${group.label}`}
                        className="sm-group-chip"
                      >
                        <CaretDown size={12} weight="bold" className="text-muted shrink-0" aria-hidden="true" />
                        {group.code && (
                          <span className="sm-group-code">{group.code}</span>
                        )}
                        <span className="sm-group-title">{group.label}</span>
                      </button>
                    ))}
                </div>
              </div>

              <p className="sm-no-print mt-2 text-xs text-muted flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="pointer-coarse:hidden">
                    Drag to pan. Hold Ctrl or Cmd and scroll to zoom.
                  </span>
                  <span className="hidden pointer-coarse:inline">
                    Drag to pan, pinch to zoom, tap a module to trace it.
                  </span>
                </span>
                <span className="pointer-coarse:hidden">
                  Hover a highlighted connector to read its label. Arrow keys navigate modules.
                </span>
              </p>
            </div>

            {/* Desktop (>= 1024px) fixed side-panel Inspector: independent scroll, never shifts diagram */}
            <aside
              aria-label="Selected module details"
              aria-live="polite"
              className={`hidden lg:block sm-no-print w-[340px] xl:w-[368px] shrink-0 ${ASIDE_H} overflow-y-auto thin-scrollbar rounded-2xl border border-border bg-surface p-5`}
            >
              <InspectorContent
                selectedNode={selectedNode}
                outgoing={outgoingEdges}
                incoming={incomingEdges}
                traceMode={traceMode}
                chainNodeCount={activeTrace.nodeIds.size}
                onJumpToNode={(id) => focusAndRevealNode(id, false)}
                onClear={handleClearSelection}
              />
            </aside>
          </div>
        </section>

        {/* Connection Index */}
        <section aria-label="Every connection index" className="mt-12 sm-no-print">
          <div className="pub-rule flex flex-wrap items-baseline justify-between gap-3 pb-3.5 mb-5">
            <div>
              <span className={PUBLIC_KICKER}>Reference</span>
              <h2 className="font-syne font-semibold text-xl sm:text-2xl text-text tracking-tight">
                Every connection
              </h2>
            </div>
            <p className="text-xs text-muted">
              Select any module in a row to inspect and highlight it above.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {FILTER_GROUPS.map((group) => {
              const groupEdges = edgesByFilterGroup[group.id]
              if (groupEdges.length === 0) return null
              const isOpenMobile = openIndexGroups.has(group.id)

              return (
                <div
                  key={group.id}
                  className="sm-index-card rounded-2xl border border-border bg-surface overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpenMobile}
                    onClick={() => toggleIndexGroup(group.id)}
                    className="md:hidden w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left border-b border-border/80 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-bright"
                  >
                    <div className="flex items-baseline gap-2 min-w-0">
                      {group.code && (
                        <span className="font-dot text-[11px] tracking-[0.14em] text-accent-bright">
                          {group.code}
                        </span>
                      )}
                      <span className="font-syne font-semibold text-sm text-text">
                        {group.label}
                      </span>
                      <span className="font-mono text-xs text-muted">({groupEdges.length})</span>
                    </div>
                    {isOpenMobile ? (
                      <CaretDown size={16} weight="regular" className="text-muted shrink-0" />
                    ) : (
                      <CaretRight size={16} weight="regular" className="text-muted shrink-0" />
                    )}
                  </button>

                  <div className="hidden md:flex items-baseline justify-between gap-2 px-5 py-3.5 border-b border-border">
                    <div className="flex items-baseline gap-2">
                      {group.code && (
                        <span className="font-dot text-[11px] tracking-[0.14em] text-accent-bright">
                          {group.code}
                        </span>
                      )}
                      <h3 className="font-syne font-semibold text-sm text-text">{group.label}</h3>
                    </div>
                    <span className="font-mono text-xs text-muted tabular-nums">
                      {groupEdges.length}
                    </span>
                  </div>

                  <div
                    className={`${isOpenMobile ? 'block' : 'hidden'} md:block sm-print-index-body`}
                  >
                    <ul className="divide-y divide-border/70">
                      {groupEdges.map((edge) => {
                        const isHighlighted = selectedId === edge.f || selectedId === edge.t

                        return (
                          <li
                            key={edge.i}
                            className={`px-4 md:px-5 py-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs transition-colors ${
                              isHighlighted ? 'bg-accent-bright/8' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => focusAndRevealNode(edge.f, true)}
                              className="min-h-[44px] pointer-fine:min-h-[26px] inline-flex items-center font-medium text-text hover:text-accent-bright underline-offset-4 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright rounded"
                            >
                              {edge.a.label}
                            </button>
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted">
                              <ArrowRight size={11} weight="regular" aria-hidden="true" />
                              <span>{edge.label}</span>
                              <ArrowRight size={11} weight="regular" aria-hidden="true" />
                            </span>
                            <button
                              type="button"
                              onClick={() => focusAndRevealNode(edge.t, true)}
                              className="min-h-[44px] pointer-fine:min-h-[26px] inline-flex items-center font-medium text-text hover:text-accent-bright underline-offset-4 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright rounded"
                            >
                              {edge.b.label}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </main>

      {/* Small-screen (< 1024px) bottom-sheet Inspector: never moves or resizes diagram */}
      {selectedNode && (
        <div
          className={`${isFullscreen ? '' : 'lg:hidden '}sm-no-print fixed inset-0 z-50 flex items-end bg-scrim/60`}
          role="dialog"
          aria-modal="true"
          aria-label={`Details for ${selectedNode.label}`}
          onClick={handleClearSelection}
        >
          <div
            aria-live="polite"
            onClick={(e) => e.stopPropagation()}
            className="frost-strong w-full max-h-[75dvh] overflow-y-auto rounded-t-3xl border-t border-border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-2xl"
          >
            <InspectorContent
              selectedNode={selectedNode}
              outgoing={outgoingEdges}
              incoming={incomingEdges}
              traceMode={traceMode}
              chainNodeCount={activeTrace.nodeIds.size}
              onJumpToNode={(id) => focusAndRevealNode(id, false)}
              onClear={handleClearSelection}
            />
          </div>
        </div>
      )}
    </div>
  )
}
