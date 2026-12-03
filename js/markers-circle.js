/* =============================================
   MARCADORES E CÍRCULO DE 150m
   ============================================= */

function adicionarMarcador() {
    alert('Clique no mapa para adicionar um marcador. Pressione ESC para cancelar.');

    const clickHandler = function (e) {
        const markerId = 'marker_' + Date.now();
        const defaultLabel = 'Marcador ' + (marcadores.length + 1);
        const novoMarcador = L.marker(e.latlng, { draggable: true }).addTo(mapa);

        novoMarcador.markerId = markerId;
        novoMarcador.bindTooltip(defaultLabel, {
            permanent: true,
            direction: 'top',
            offset: [0, -35],
            className: 'marker-label-tooltip'
        });

        marcadores.push({ id: markerId, marker: novoMarcador, label: defaultLabel, circulo: null });
        marcador = novoMarcador;

        configurarPopupMarcador(novoMarcador, false, markerId);

        mapa.off('click', clickHandler);
        document.removeEventListener('keydown', escHandler);

        novoMarcador.on('drag', function () {
            const dados = obterDadosMarcador(markerId);
            if (dados && dados.circulo) {
                dados.circulo.setLatLng(novoMarcador.getLatLng());
            }
        });
    };

    mapa.on('click', clickHandler);

    const escHandler = function (e) {
        if (e.key === 'Escape') {
            mapa.off('click', clickHandler);
            document.removeEventListener('keydown', escHandler);
            alert('Modo de adição de marcador cancelado.');
        }
    };

    document.addEventListener('keydown', escHandler);
}

function obterDadosMarcador(markerId) {
    return marcadores.find(m => m.id === markerId) || null;
}

function editarRotuloMarcador(markerId) {
    const dados = obterDadosMarcador(markerId);
    if (!dados) return;

    const novoRotulo = prompt('Digite o rótulo do marcador:', dados.label);
    if (novoRotulo === null) return;

    const texto = novoRotulo.trim() || dados.label;
    dados.label = texto;

    if (dados.marker.getTooltip()) {
        dados.marker.setTooltipContent(texto);
    } else {
        dados.marker.bindTooltip(texto, {
            permanent: true,
            direction: 'top',
            offset: [0, -35],
            className: 'marker-label-tooltip'
        });
    }

    configurarPopupMarcador(dados.marker, false, markerId);
    dados.marker.openPopup();
}

function configurarPopupMarcador(marker, isSearchMarker = false, markerId = null) {
    const dados = markerId ? obterDadosMarcador(markerId) : null;
    const titulo = isSearchMarker ? 'Marcador de Busca' : (dados ? dados.label : 'Marcador');
    const idArg = markerId ? `'${markerId}'` : 'null';
    const temCirculo = dados ? Boolean(dados.circulo) : Boolean(marker._circulo || (isSearchMarker && circuloAtivo));

    const btnEditarRotulo = !isSearchMarker && markerId
        ? `<button class="btn-editar-rotulo" onclick="editarRotuloMarcador('${markerId}')">
                <i class="fas fa-edit"></i> Editar Rótulo
           </button>`
        : '';

    const popupContent = `
        <div class="marker-popup">
            <b>${titulo}</b><br>
            ${btnEditarRotulo}
            <button class="btn-remover" onclick="removerMarcador(${isSearchMarker}, ${idArg})">
                <i class="fas fa-trash"></i> Remover Marcador
            </button>
            <button class="btn-circulo" onclick="toggleCirculo(${idArg})">
                <i class="fas fa-circle"></i> ${temCirculo ? 'Desativar' : 'Ativar'} Círculo (150m)
            </button>
            <button class="btn-arrastar" onclick="alternarArrasteMarcador(${isSearchMarker}, ${idArg})">
                <i class="fas fa-arrows-alt"></i> ${marker.dragging.enabled() ? 'Desativar' : 'Ativar'} Arraste
            </button>
        </div>
    `;
    marker.bindPopup(popupContent);
}

function removerMarcador(isSearchMarker = false, markerId = null) {
    if (isSearchMarker && marcadorBusca) {
        if (marcadorBusca._circulo) {
            mapa.removeLayer(marcadorBusca._circulo);
            marcadorBusca._circulo = null;
        }
        mapa.removeLayer(marcadorBusca);
        marcadorBusca = null;
    } else if (!isSearchMarker && markerId) {
        const idx = marcadores.findIndex(m => m.id === markerId);
        if (idx !== -1) {
            if (marcadores[idx].circulo) {
                mapa.removeLayer(marcadores[idx].circulo);
            }
            const removido = marcadores[idx].marker;
            mapa.removeLayer(removido);
            marcadores.splice(idx, 1);
            if (marcador === removido) {
                marcador = marcadores.length > 0 ? marcadores[marcadores.length - 1].marker : null;
            }
        }
    } else if (!isSearchMarker && marcador) {
        mapa.removeLayer(marcador);
        marcadores = marcadores.filter(m => m.marker !== marcador);
        marcador = marcadores.length > 0 ? marcadores[marcadores.length - 1].marker : null;
    }

    circuloAtivo = marcadores.some(m => m.circulo !== null) || Boolean(circulo);
    atualizarBotaoCirculo();
}

function alternarArrasteMarcador(isSearchMarker = false, markerId = null) {
    const dados = markerId ? obterDadosMarcador(markerId) : null;
    const marker = isSearchMarker ? marcadorBusca : (dados ? dados.marker : marcador);
    if (!marker) return;

    if (marker.dragging.enabled()) {
        marker.dragging.disable();
        marker.closePopup();
        configurarPopupMarcador(marker, isSearchMarker, markerId);
        marker.openPopup();
        alert('Arraste do marcador desativado.');
    } else {
        marker.dragging.enable();
        marker.closePopup();
        configurarPopupMarcador(marker, isSearchMarker, markerId);
        marker.openPopup();
        alert('Arraste do marcador ativado. Agora você pode arrastar o marcador.');
    }
}

function toggleCirculo(markerId = null) {
    const dados = markerId ? obterDadosMarcador(markerId) : null;

    if (dados) {
        marcador = dados.marker;
        if (dados.circulo) {
            mapa.removeLayer(dados.circulo);
            dados.circulo = null;
        } else {
            dados.circulo = L.circle(dados.marker.getLatLng(), {
                radius: 150,
                className: 'circle-radius'
            }).addTo(mapa);
        }
        circuloAtivo = marcadores.some(m => m.circulo !== null) || Boolean(circulo);
        atualizarBotaoCirculo();
        configurarPopupMarcador(dados.marker, false, markerId);
        dados.marker.openPopup();
        return;
    }

    const currentMarker = marcadorBusca || marcador;
    if (!currentMarker) {
        alert('Adicione um marcador primeiro!');
        return;
    }

    if (!currentMarker._circulo) {
        const posicao = currentMarker.getLatLng();
        currentMarker._circulo = L.circle(posicao, {
            radius: 150,
            className: 'circle-radius'
        }).addTo(mapa);

        circulo = currentMarker._circulo;
        circuloAtivo = true;
        atualizarBotaoCirculo();

        currentMarker.on('drag', function () {
            if (currentMarker._circulo) currentMarker._circulo.setLatLng(currentMarker.getLatLng());
        });
    } else {
        mapa.removeLayer(currentMarker._circulo);
        currentMarker._circulo = null;
        if (circulo === currentMarker._circulo || !marcadores.some(m => m.circulo !== null)) {
            circulo = null;
        }
        circuloAtivo = marcadores.some(m => m.circulo !== null) || Boolean(circulo);
        atualizarBotaoCirculo();
    }
}

function atualizarBotaoCirculo() {
    const botao = document.getElementById('btnCirculo');
    if (!botao) return;

    if (circuloAtivo) {
        botao.innerHTML = '<i class="fas fa-times-circle"></i> Desativar Círculo (150m)';
        botao.classList.add('active');
        botao.style.background = '#1a68d1';
    } else {
        botao.innerHTML = '<i class="fas fa-circle"></i> Ativar Círculo (150m)';
        botao.classList.remove('active');
        botao.style.background = '#2F80ED';
    }
}