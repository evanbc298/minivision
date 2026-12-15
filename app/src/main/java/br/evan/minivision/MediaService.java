package br.evan.minivision;

import android.service.notification.NotificationListenerService;

/**
 * Serviço vazio, só para o MINI VISION poder ser um "ouvinte de notificações".
 * É o que o Android exige para o app ler e controlar a música que está tocando
 * (Spotify e outros). O app não lê o conteúdo das notificações; só usa esse
 * status para acessar a sessão de mídia ativa.
 */
public class MediaService extends NotificationListenerService {
}
