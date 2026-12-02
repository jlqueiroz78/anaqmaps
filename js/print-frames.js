/* ==========================================================================
   GERENCIADOR DE MOLDURAS DE IMPRESSÃO A4 (RETRATO E PAISAGEM)
   Projeto: AnaqMaps - Vigilância Ambiental Mooca
   ========================================================================== */

const PrintFramesManager = {
    // Dimensões físicas exatas (em mm) sincronizadas com css/print-landscape.css e css/print-portrait.css
    // @page margin: 8mm | .container border: 0.5mm + padding: 2mm | .map-container border: 0.25mm
    CONFIG: {
        A4_LANDSCAPE: {
            widthMm: 297,
            heightMm: 210,
            sheetWidthMm: 281,
            sheetHeightMm: 193,
            headerHeightMm: 19,
            headerGapMm: 2,
            mapWidthMm: 275.5,
            mapHeightMm: 166.5,
            ratio: 275.5 / 166.5, // ~1.6547 (proporção exata da área do mapa impresso)
            name: 'Paisagem',
            cssClass: 'a4-landscape',
            bodyClass: 'modo-paisagem'
        },
        A4_PORTRAIT: {
            widthMm: 210,
            heightMm: 297,
            sheetWidthMm: 194,
            sheetHeightMm: 280,
            headerHeightMm: 22,
            headerGapMm: 2,
            mapWidthMm: 188.5,
            mapHeightMm: 250.5,
            ratio: 188.5 / 250.5, // ~0.7525 (proporção exata da área do mapa impresso)
            name: 'Retrato',
            cssClass: 'a4-portrait',
            bodyClass: 'modo-retrato'
        }
    },

    // Estado interno
    orientacaoAtual: 'landscape',
    molduraVisivel: false,
    modoAjustarTela: true,
    isPreparingPrint: false,
    savedPrintCenter: null,
    savedPrintZoom: null,
    savedZoomSnap: null,
    lastCapturedFrame: null,

    /**
     * Inicializa os observadores e eventos da moldura
     */
    init: function () {
        // Sincroniza classe inicial do body com a orientação padrão
        this.sincronizarClasseBody();

        window.addEventListener('resize', () => {
            if (this.molduraVisivel) {
                this.atualizarDimensoesNaTela();
            }
        });

        // Mantém as coordenadas da moldura sempre atualizadas enquanto visível
        if (typeof mapa !== 'undefined' && mapa.on) {
            mapa.on('move zoom moveend zoomend', () => {
                if (this.molduraVisivel && !this.isPreparingPrint) {
                    this.atualizarCoordenadasMoldura();
                }
            });
        }

        // Eventos de impressão nativos (suporte tanto ao botão quanto a Ctrl+P)
        window.addEventListener('beforeprint', () => {
            if (this.isPreparingPrint) {
                if (typeof mapa !== 'undefined' && mapa.invalidateSize) {
                    mapa.invalidateSize({ animate: false });
                }
                return;
            }
            this.prepararParaImpressaoDireta();
        });

        window.addEventListener('afterprint', () => {
            this.posImpressaoCleanup();
        });

        console.log('PrintFramesManager: Inicializado com suporte exato a Retrato e Paisagem');
    },

    /**
     * Obtém as configurações da orientação atual ou informada
     */
    getOrientacaoConfig: function (orientacao) {
        const opt = orientacao || this.orientacaoAtual;
        return opt === 'portrait' ? this.CONFIG.A4_PORTRAIT : this.CONFIG.A4_LANDSCAPE;
    },

    /**
     * Garante que o body possua a classe correspondente à orientação atual
     */
    sincronizarClasseBody: function (orientacao) {
        const config = this.getOrientacaoConfig(orientacao);
        document.body.classList.remove('modo-retrato', 'modo-paisagem');
        document.body.classList.add(config.bodyClass);
    },

    /**
     * Define a orientação atual da moldura ('landscape' ou 'portrait')
     */
    setOrientacao: function (novaOrientacao) {
        if (novaOrientacao !== 'landscape' && novaOrientacao !== 'portrait') {
            console.warn('Orientação inválida para moldura:', novaOrientacao);
            return;
        }

        this.orientacaoAtual = novaOrientacao;
        this.sincronizarClasseBody(novaOrientacao);

        // Sincroniza select existente na interface
        const selectOrientacao = document.getElementById('orientacao');
        if (selectOrientacao && selectOrientacao.value !== novaOrientacao) {
            selectOrientacao.value = novaOrientacao;
        }

        if (this.molduraVisivel) {
            this.atualizarMolduraVisual();
        }
    },

    /**
     * Alterna entre Retrato e Paisagem
     */
    alternarOrientacao: function () {
        const nova = this.orientacaoAtual === 'landscape' ? 'portrait' : 'landscape';
        this.setOrientacao(nova);
        return nova;
    },

    /**
     * Exibe ou oculta a moldura A4 na tela
     */
    toggleMoldura: function (forcarVisivel) {
        const moldura = document.getElementById('printFrame');
        const label = document.getElementById('printFrameLabel');
        const controls = document.querySelector('.print-frame-controls');
        const btnToggle = document.getElementById('btnToggleMoldura');

        if (typeof forcarVisivel === 'boolean') {
            this.molduraVisivel = forcarVisivel;
        } else {
            this.molduraVisivel = !this.molduraVisivel;
        }

        if (typeof molduraVisivel !== 'undefined') {
            window.molduraVisivel = this.molduraVisivel;
        }

        if (this.molduraVisivel) {
            if (moldura) moldura.style.display = 'flex';
            if (label) label.style.display = 'block';
            if (controls) controls.style.display = 'block';

            this.atualizarMolduraVisual();

            if (btnToggle) {
                btnToggle.innerHTML = '<i class="fas fa-eye-slash"></i> Ocultar Moldura A4';
                btnToggle.classList.add('active');
            }

            document.querySelectorAll('.frame-toggle-btn').forEach(b => {
                b.innerHTML = '<i class="fas fa-eye-slash"></i> Ocultar Moldura';
            });
        } else {
            if (moldura) moldura.style.display = 'none';
            if (label) label.style.display = 'none';
            if (controls) controls.style.display = 'none';
            this.lastCapturedFrame = null;

            if (btnToggle) {
                btnToggle.innerHTML = '<i class="fas fa-crop-alt"></i> Mostrar Moldura A4';
                btnToggle.classList.remove('active');
            }

            document.querySelectorAll('.frame-toggle-btn').forEach(b => {
                b.innerHTML = '<i class="fas fa-crop-alt"></i> Mostrar Moldura';
            });
        }
    },

    /**
     * Atualiza o visual interno e as classes da moldura na tela
     */
    atualizarMolduraVisual: function () {
        const moldura = document.getElementById('printFrame');
        const label = document.getElementById('printFrameLabel');
        const config = this.getOrientacaoConfig();

        if (!moldura) return;

        moldura.className = `print-frame ${config.cssClass}`;

        const titulo = document.getElementById('map-title')?.value ||
                       document.getElementById('tituloImpressao')?.value ||
                       'Vigilância Ambiental Mooca';

        moldura.innerHTML = `
            <div class="frame-preview-header">
                <span class="frame-preview-title"><i class="fas fa-file-alt"></i> ${this.escapeHtml(titulo)}</span>
                <span class="frame-preview-badge">A4 ${config.name} (${config.widthMm} × ${config.heightMm} mm)</span>
            </div>
            <div id="printFrameMapArea" class="frame-map-area">
                <span class="frame-corner nw"></span>
                <span class="frame-corner ne"></span>
                <span class="frame-corner sw"></span>
                <span class="frame-corner se"></span>
            </div>
        `;

        if (label) {
            label.textContent = `ÁREA DE IMPRESSÃO A4 (${config.name.toUpperCase()})`;
        }

        const orientBadge = document.getElementById('printFrameOrientationBadge');
        if (orientBadge) {
            orientBadge.textContent = `Moldura A4 • ${config.name}`;
        }

        this.atualizarDimensoesNaTela();
    },

    /**
     * Calcula as dimensões proporcionais da moldura e da área de mapa dentro do container da tela
     */
    calcularDimensoesNaTela: function (orientacao) {
        const mapContainer = document.querySelector('.map-container');
        if (!mapContainer) return null;

        const config = this.getOrientacaoConfig(orientacao);
        const containerWidth = mapContainer.clientWidth;
        const containerHeight = mapContainer.clientHeight;
        if (containerWidth <= 0 || containerHeight <= 0) return null;

        const margemSeguranca = 64;
        const maxW = Math.max(200, containerWidth - margemSeguranca);
        const maxH = Math.max(200, containerHeight - margemSeguranca);

        const scale = Math.min(maxW / config.sheetWidthMm, maxH / config.sheetHeightMm);
        const paddingPerSideMm = (config.sheetWidthMm - config.mapWidthMm) / 2; // 2.75mm

        return {
            scale: scale,
            sheetWidthPx: config.sheetWidthMm * scale,
            sheetHeightPx: config.sheetHeightMm * scale,
            paddingPx: paddingPerSideMm * scale,
            headerHeightPx: config.headerHeightMm * scale,
            headerGapPx: config.headerGapMm * scale,
            mapWidthPx: config.mapWidthMm * scale,
            mapHeightPx: config.mapHeightMm * scale
        };
    },

    /**
     * Dimensiona e posiciona a moldura na tela com a proporção exata do mapa impresso
     */
    atualizarDimensoesNaTela: function () {
        const moldura = document.getElementById('printFrame');
        const label = document.getElementById('printFrameLabel');
        const mapContainer = document.querySelector('.map-container');

        if (!moldura || !mapContainer || moldura.style.display === 'none') return;

        const dims = this.calcularDimensoesNaTela(this.orientacaoAtual);
        if (!dims) return;

        moldura.style.width = dims.sheetWidthPx.toFixed(2) + 'px';
        moldura.style.height = dims.sheetHeightPx.toFixed(2) + 'px';
        moldura.style.padding = dims.paddingPx.toFixed(2) + 'px';

        const headerEl = moldura.querySelector('.frame-preview-header');
        if (headerEl) {
            headerEl.style.height = dims.headerHeightPx.toFixed(2) + 'px';
            headerEl.style.marginBottom = dims.headerGapPx.toFixed(2) + 'px';
        }

        const mapArea = document.getElementById('printFrameMapArea');
        if (mapArea) {
            mapArea.style.width = dims.mapWidthPx.toFixed(2) + 'px';
            mapArea.style.height = dims.mapHeightPx.toFixed(2) + 'px';
        }

        if (label) {
            const targetRect = (mapArea || moldura).getBoundingClientRect();
            const containerRect = mapContainer.getBoundingClientRect();
            const topPos = Math.max(10, targetRect.top - containerRect.top + 8);
            const leftPos = Math.max(10, targetRect.left - containerRect.left + 8);
            label.style.top = topPos + 'px';
            label.style.left = leftPos + 'px';
        }

        this.atualizarCoordenadasMoldura();
    },

    /**
     * Atualiza o cache de coordenadas enquadradas e exibe no painel flutuante da moldura
     */
    atualizarCoordenadasMoldura: function () {
        const frameData = this.capturarDadosMoldura(this.orientacaoAtual, true);
        if (frameData) {
            this.lastCapturedFrame = frameData;
        }

        const coordsEl = document.getElementById('printFrameCoords');
        if (coordsEl && frameData && frameData.bounds) {
            const nw = frameData.bounds.getNorthWest();
            const se = frameData.bounds.getSouthEast();
            coordsEl.innerHTML = `
                <div><strong>NO:</strong> ${nw.lat.toFixed(5)}, ${nw.lng.toFixed(5)}</div>
                <div><strong>SE:</strong> ${se.lat.toFixed(5)}, ${se.lng.toFixed(5)}</div>
            `;
        }
    },

    /**
     * Sincroniza metadados para impressão (título, preview na moldura, data)
     */
    sincronizarMetadados: function () {
        const titulo = document.getElementById('tituloImpressao')?.value ||
                       document.getElementById('map-title')?.value ||
                       'Vigilância Ambiental Mooca - Mapeamento';

        const printTitleElem = document.getElementById('print-title');
        if (printTitleElem) printTitleElem.textContent = titulo;

        const previewTitle = document.querySelector('#printFrame .frame-preview-title');
        if (previewTitle) {
            previewTitle.innerHTML = `<i class="fas fa-file-alt"></i> ${this.escapeHtml(titulo)}`;
        }

        const dataFormatada = new Date().toLocaleDateString('pt-BR');
        const horaFormatada = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        document.body.setAttribute('data-print-date', `${dataFormatada} às ${horaFormatada}`);

        const dateLabel = document.getElementById('print-date-label');
        if (dateLabel) dateLabel.textContent = `${dataFormatada} ${horaFormatada}`;
    },

    /**
     * Gera a lista dinâmica de itens para a legenda da folha de impressão (quando presente)
     */
    atualizarLegendaTecnica: function () {
        const containerLegenda = document.getElementById('print-legend-items');
        if (!containerLegenda) return;

        let html = '';

        if (typeof polygons !== 'undefined' && polygons.length > 0) {
            html += `
                <div class="legend-item">
                    <span class="legend-color-box" style="background: rgba(128, 128, 112, 0.4); border-color: #808070;"></span>
                    <span>Polígonos Desenhados (${polygons.length})</span>
                </div>
            `;
        }

        if (typeof importedKmlLayers !== 'undefined' && importedKmlLayers.length > 0) {
            importedKmlLayers.forEach(camada => {
                const cor = camada.cor || '#3498db';
                html += `
                    <div class="legend-item">
                        <span class="legend-color-box" style="background: ${cor}; border-color: ${cor};"></span>
                        <span>${this.escapeHtml(camada.nome || 'Camada KML')}</span>
                    </div>
                `;
            });
        }

        if (typeof circuloAtivo !== 'undefined' && circuloAtivo) {
            html += `
                <div class="legend-item">
                    <span class="legend-color-box" style="background: rgba(231, 76, 60, 0.2); border: 1.5px dashed #e74c3c;"></span>
                    <span>Raio de Amostragem (150m)</span>
                </div>
            `;
        }

        if (typeof marcador !== 'undefined' && marcador) {
            html += `
                <div class="legend-item">
                    <i class="fas fa-map-marker-alt" style="color: #e74c3c;"></i>
                    <span>Ponto de Amostragem</span>
                </div>
            `;
        }

        if (!html) {
            html = `
                <div class="legend-item">
                    <span class="legend-color-box" style="background: rgba(47, 128, 237, 0.3); border-color: #2F80ED;"></span>
                    <span>Área Mapeada Geral</span>
                </div>
            `;
        }

        containerLegenda.innerHTML = html;
    },

    /**
     * Captura as coordenadas exatas (centro projetado, zoom, bounds e dimensões em px)
     * da área de mapa enquadrada na moldura selecionada.
     */
    capturarDadosMoldura: function (orientacao, apenasSeVisivel) {
        if (typeof mapa === 'undefined' || !mapa.containerPointToLatLng) return null;

        const mapContainer = mapa.getContainer();
        const mapRect = mapContainer.getBoundingClientRect();
        if (mapRect.width <= 0 || mapRect.height <= 0) return null;

        const mapArea = document.getElementById('printFrameMapArea');
        const moldura = document.getElementById('printFrame');

        let nwPoint = null;
        let sePoint = null;
        let frameWidthPx = 0;
        let frameHeightPx = 0;

        if (this.molduraVisivel && moldura && moldura.style.display !== 'none' && mapArea) {
            const areaRect = mapArea.getBoundingClientRect();
            if (areaRect.width > 0 && areaRect.height > 0) {
                nwPoint = L.point(areaRect.left - mapRect.left, areaRect.top - mapRect.top);
                sePoint = L.point(areaRect.right - mapRect.left, areaRect.bottom - mapRect.top);
                frameWidthPx = areaRect.width;
                frameHeightPx = areaRect.height;
            }
        }

        // Fallback quando a moldura não está visível: usa o retângulo virtual centralizado da orientação
        if (!nwPoint || !sePoint) {
            if (apenasSeVisivel) return null;

            const dims = this.calcularDimensoesNaTela(orientacao || this.orientacaoAtual);
            if (!dims) return null;

            const centerX = mapRect.width / 2;
            const centerY = mapRect.height / 2;
            const offsetTop = (dims.headerHeightPx + dims.headerGapPx) / 2;

            frameWidthPx = dims.mapWidthPx;
            frameHeightPx = dims.mapHeightPx;

            nwPoint = L.point(centerX - frameWidthPx / 2, centerY - frameHeightPx / 2 + offsetTop);
            sePoint = L.point(centerX + frameWidthPx / 2, centerY + frameHeightPx / 2 + offsetTop);
        }

        const centerPoint = L.point(
            (nwPoint.x + sePoint.x) / 2,
            (nwPoint.y + sePoint.y) / 2
        );

        const nw = mapa.containerPointToLatLng(nwPoint);
        const se = mapa.containerPointToLatLng(sePoint);
        const center = mapa.containerPointToLatLng(centerPoint);

        return {
            bounds: L.latLngBounds(nw, se),
            center: center,
            screenZoom: mapa.getZoom(),
            frameWidthPx: frameWidthPx,
            frameHeightPx: frameHeightPx
        };
    },

    /**
     * Aplica o centro e o zoom exatos no viewport de impressão para que as coordenadas
     * impressas correspondam 1:1 às coordenadas enquadradas na moldura.
     */
    aplicarEnquadramentoImpressao: function (frameData) {
        if (typeof mapa === 'undefined' || !mapa.invalidateSize) return;

        mapa.invalidateSize({ animate: false });

        if (frameData && frameData.center && frameData.frameWidthPx > 0 && frameData.frameHeightPx > 0) {
            const printSize = mapa.getSize();
            if (printSize.x > 0 && printSize.y > 0) {
                const zoomDeltaX = Math.log2(printSize.x / frameData.frameWidthPx);
                const zoomDeltaY = Math.log2(printSize.y / frameData.frameHeightPx);
                const rawTargetZoom = frameData.screenZoom + (zoomDeltaX + zoomDeltaY) / 2;

                const minZoom = typeof mapa.getMinZoom === 'function' ? mapa.getMinZoom() : 0;
                const maxZoom = typeof mapa.getMaxZoom === 'function' ? mapa.getMaxZoom() : 20;
                const targetZoom = Math.max(minZoom, Math.min(maxZoom, rawTargetZoom));

                if (this.savedZoomSnap === null) {
                    this.savedZoomSnap = mapa.options.zoomSnap;
                }
                mapa.options.zoomSnap = 0;
                mapa.setView(frameData.center, targetZoom, { animate: false });
                return;
            }
        }

        if (frameData && frameData.bounds) {
            if (this.savedZoomSnap === null) {
                this.savedZoomSnap = mapa.options.zoomSnap;
            }
            mapa.options.zoomSnap = 0;
            mapa.fitBounds(frameData.bounds, {
                animate: false,
                padding: [0, 0]
            });
        }
    },

    /**
     * Aguarda o carregamento dos tiles do novo zoom/enquadramento antes de abrir a impressão
     */
    aguardarTilesCarregarem: function (callback) {
        let called = false;
        const finish = () => {
            if (called) return;
            called = true;
            requestAnimationFrame(() => {
                setTimeout(callback, 150);
            });
        };

        const loadingLayers = [];
        if (typeof mapa !== 'undefined' && mapa.eachLayer) {
            mapa.eachLayer(layer => {
                if (layer instanceof L.TileLayer && typeof layer.isLoading === 'function' && layer.isLoading()) {
                    loadingLayers.push(layer);
                }
            });
        }

        if (loadingLayers.length === 0) {
            finish();
            return;
        }

        let remaining = loadingLayers.length;
        const onLoad = () => {
            remaining -= 1;
            if (remaining <= 0) {
                finish();
            }
        };

        loadingLayers.forEach(layer => {
            layer.once('load', onLoad);
        });

        setTimeout(() => {
            loadingLayers.forEach(layer => layer.off('load', onLoad));
            finish();
        }, 1800);
    },

    /**
     * Garante a tag @page dinâmica para o formato selecionado
     */
    atualizarEstiloPaginaDinamico: function (orientacao) {
        let styleTag = document.getElementById('dynamic-print-style');
        if (!styleTag) {
            styleTag = document.createElement('style');
            styleTag.id = 'dynamic-print-style';
            document.head.appendChild(styleTag);
        }

        styleTag.innerHTML = `
            @page {
                size: A4 ${orientacao};
                margin: 8mm;
            }
        `;
    },

    /**
     * Prepara e dispara a impressão A4 com a moldura selecionada
     */
    prepararEImprimir: function (orientacaoDesejada) {
        if (this.isPreparingPrint) return;

        const orientacao = orientacaoDesejada ||
                           document.getElementById('orientacao')?.value ||
                           this.orientacaoAtual;

        this.setOrientacao(orientacao);
        this.sincronizarMetadados();
        this.atualizarLegendaTecnica();
        this.atualizarEstiloPaginaDinamico(orientacao);

        // Salva estado original da tela e captura coordenadas exatas da moldura ANTES de alterar o layout
        let frameData = null;
        if (typeof mapa !== 'undefined' && mapa.getCenter) {
            this.savedPrintCenter = mapa.getCenter();
            this.savedPrintZoom = mapa.getZoom();
            this.savedZoomSnap = mapa.options.zoomSnap;
            frameData = this.capturarDadosMoldura(orientacao, false);
        }

        this.isPreparingPrint = true;
        document.body.classList.add('preparando-impressao');

        // Aplica dimensões físicas de impressão e ajusta centro/zoom exatos para carregar tiles corretos
        this.aplicarEnquadramentoImpressao(frameData);

        this.aguardarTilesCarregarem(() => {
            window.print();
        });
    },

    /**
     * Tratamento para impressão disparada diretamente via Ctrl+P
     */
    prepararParaImpressaoDireta: function () {
        const orientacao = document.getElementById('orientacao')?.value || this.orientacaoAtual;
        this.orientacaoAtual = orientacao;
        this.sincronizarClasseBody(orientacao);
        this.sincronizarMetadados();
        this.atualizarLegendaTecnica();
        this.atualizarEstiloPaginaDinamico(orientacao);

        if (typeof mapa !== 'undefined' && mapa.getCenter) {
            this.savedPrintCenter = mapa.getCenter();
            this.savedPrintZoom = mapa.getZoom();
            this.savedZoomSnap = mapa.options.zoomSnap;

            const frameData = this.molduraVisivel
                ? (this.lastCapturedFrame || this.capturarDadosMoldura(orientacao, false))
                : this.capturarDadosMoldura(orientacao, false);

            this.aplicarEnquadramentoImpressao(frameData);
        }
    },

    /**
     * Limpeza pós-impressão: restaura o mapa e a interface exatamente como estavam na tela
     */
    posImpressaoCleanup: function () {
        this.isPreparingPrint = false;
        document.body.classList.remove('preparando-impressao');

        const styleTag = document.getElementById('dynamic-print-style');
        if (styleTag && styleTag.parentNode) {
            styleTag.parentNode.removeChild(styleTag);
        }

        if (typeof mapa !== 'undefined' && mapa.invalidateSize) {
            if (this.savedZoomSnap !== null) {
                mapa.options.zoomSnap = this.savedZoomSnap;
            }
            mapa.invalidateSize({ animate: false });
            if (this.savedPrintCenter !== null && this.savedPrintZoom !== null) {
                mapa.setView(this.savedPrintCenter, this.savedPrintZoom, { animate: false });
            }
        }

        this.savedPrintCenter = null;
        this.savedPrintZoom = null;
        this.savedZoomSnap = null;

        if (this.molduraVisivel) {
            requestAnimationFrame(() => {
                this.atualizarDimensoesNaTela();
            });
        }
    },

    /**
     * Utilitário para escape de strings HTML
     */
    escapeHtml: function (str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
};

// Auto-inicialização quando o DOM estiver pronto
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => PrintFramesManager.init());
} else {
    PrintFramesManager.init();
}
