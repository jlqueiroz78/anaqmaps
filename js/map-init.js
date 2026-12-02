/* =============================================
   INICIALIZAÇÃO DO MAPA E CONTROLES
   ============================================= */

// Mapa base com zoom fracionário de alta precisão
const mapa = L.map('map', {
    zoomSnap: 0,               // Permite qualquer nível de zoom fracionário
    zoomDelta: 0.1,            // Passo fino padrão para teclado/controles
    wheelPxPerZoomLevel: 150,  // Scroll do mouse mais suave e preciso
    wheelDebounceTime: 40
}).setView([-23.5664559, -46.5776674], 17);

// Ajusta o zoom do mapa em passos exatos de metros (baseado na largura padrão de 100px da barra de escala)
function ajustarZoomPorMetros(deltaMetros) {
    const lat = mapa.getCenter().lat;
    const zoomAtual = mapa.getZoom();
    const metrosPorPixel = (40075016.686 * Math.cos(lat * Math.PI / 180)) / (256 * Math.pow(2, zoomAtual));
    const metrosAtuais = metrosPorPixel * 100;
    const novosMetros = Math.max(2, metrosAtuais + deltaMetros);
    const novoZoom = zoomAtual + Math.log2(metrosAtuais / novosMetros);

    const minZ = mapa.getMinZoom();
    const maxZ = mapa.getMaxZoom();
    mapa.setZoom(Math.min(maxZ, Math.max(minZ, novoZoom)));
}

// Sobrescreve os botões + e - para aumentar/diminuir de 10m em 10m
mapa.zoomIn = function (delta, options) {
    ajustarZoomPorMetros(-10);
    return this;
};

mapa.zoomOut = function (delta, options) {
    ajustarZoomPorMetros(10);
    return this;
};

async function inicializarCamadaBase() {     
   
        L.tileLayer(
            `https://maps.geoapify.com/v1/tile/osm-bright-grey/{z}/{x}/{y}.png?apiKey=ab3f94f3df1c44b88c3777a7a6b2f98a`,
            {
                attribution:
                    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> ' +
                    'contributors &copy; <a href="https://www.geoapify.com/">Geoapify</a> | &copy; AnaqMaps',
                subdomains: 'abcd',
                maxZoom: 20,
                minZoom: 0
            }
        ).addTo(mapa);
        
    } 

inicializarCamadaBase();

// Grupo de features desenhadas
drawnItems = new L.FeatureGroup();
mapa.addLayer(drawnItems);

// Controle de desenho
configurarIdiomaLeafletDraw();

drawControl = new L.Control.Draw({
    position: 'topleft',
    draw: {
        polygon: defaultPolygonDrawOptions,
        polyline: false,
        rectangle: false,
        circle: false,
        marker: false,
        circlemarker: false
    },
    edit: {
        featureGroup: drawnItems,
        remove: true
    }
});
mapa.addControl(drawControl);

// Controle de escala
L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(mapa);

/* =============================================
   EVENTOS DO LEAFLET DRAW
   ============================================= */

// Polígono criado
mapa.on(L.Draw.Event.CREATED, function (e) {
    const layer = e.layer;
    drawnItems.addLayer(layer);

    const polygonId = 'polygon_' + Date.now();
    layer.polygonId = polygonId;

    const polygonData = {
        id: polygonId,
        layer: layer,
        name: 'Polígono ' + (polygons.length + 1),
        type: 'drawn',
        visible: true
    };

    polygons.push(polygonData);

    configurarCliquePoligono(layer);

    if (isDraggingEnabled) {
        configurarArrastePoligono(layer);
    }

    layer.bindPopup(`
        <div style="text-align: center;">
            <b>${polygonData.name}</b><br>
            <small style="color: #666;">Polígono Desenhado</small><br><br>
            <button onclick="adicionarRotuloParaPoligono('${polygonId}')">Adicionar/Editar Rótulo</button>
            <button onclick="removerPoligonoIndividual('${polygonId}')">Remover Polígono</button>
        </div>
    `);

    // Resetar botão
    polygonDrawer = null;
    const btn = document.getElementById('btnDesenharPoligono') || document.querySelector('.tool-btn.draw');
    if (btn) {
        btn.innerHTML = '<i class="fas fa-draw-polygon"></i> Desenhar Polígono';
        btn.classList.remove('active');
    }

    atualizarListaPoligonos();
    atualizarControlesPoligonos();
    atualizarContadorPoligonos();

    const select = document.getElementById('poligonoSelecionado');
    if (select) select.value = polygonId;
});

// Desenho interrompido/cancelado
mapa.on(L.Draw.Event.DRAWSTOP, function () {
    polygonDrawer = null;
    const btn = document.getElementById('btnDesenharPoligono') || document.querySelector('.tool-btn.draw');
    if (btn) {
        btn.innerHTML = '<i class="fas fa-draw-polygon"></i> Desenhar Polígono';
        btn.classList.remove('active');
    }
});

// Polígonos removidos via ferramenta de edição
mapa.on(L.Draw.Event.DELETED, function (e) {
    const layers = e.layers;
    layers.eachLayer(function (layer) {
        if (layer.polygonId) {
            const polygonId = layer.polygonId;
            polygons = polygons.filter(p => p.id !== polygonId);
            selectedPolygonIds = selectedPolygonIds.filter(id => id !== polygonId);

            const labelsParaRemover = polygonLabels.filter(label => label.polygonId === polygonId);
            labelsParaRemover.forEach(labelData => {
                mapa.removeLayer(labelData.layer);
            });
            polygonLabels = polygonLabels.filter(label => label.polygonId !== polygonId);
        }
    });
    atualizarListaPoligonos();
    atualizarControlesPoligonos();
    atualizarContadorPoligonos();
    atualizarTransparenciaRotulos();
});

// Polígonos editados
mapa.on(L.Draw.Event.EDITED, function (e) {
    const layers = e.layers;
    layers.eachLayer(function (layer) {
        if (layer.polygonId) {
            atualizarRotuloPoligono(layer.polygonId);
        }
    });
});