-- ═══════════════════════════════════════════════════════════════════════════
--  012 — Firmas de lucas@ y ariel@arlequin.com.ar
--  Pegar en Supabase → SQL Editor → Run. Requiere la 011.
--
--  Firma HTML (tarjeta de firma-lucas-arlequin.html): tabla de imágenes
--  recortadas (2x, nítidas en retina) con links a WhatsApp, mail y web.
--  Imágenes en public/Firma/lucas/ y public/Firma/ariel/ (ariel = misma
--  tarjeta con nombre, cargo y mail cambiados). Se sirven desde el sitio:
--  hay que deployar antes de mandar mails. El texto de arriba/abajo se
--  vacía porque nombre y cargo ya están en la imagen.
--  Cada uno la puede cambiar después desde /mails → Firma.
-- ═══════════════════════════════════════════════════════════════════════════

update public.mailboxes
set signature_html = $sig$
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-spacing:0;font-size:0;line-height:0;">
<tr>
<td style="padding:0;vertical-align:top;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-spacing:0;font-size:0;line-height:0;">
<tr><td colspan="3" style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/lucas/p01.png" width="290" height="100" alt="Lucas Rementeria, fundador y director de diseño" style="display:block;border:0;"></td></tr>
<tr><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/lucas/p02.png" width="45" height="46" alt="" style="display:block;border:0;"></td><td style="padding:0;vertical-align:top;"><a href="https://wa.me/5491155706893" target="_blank" rel="noopener noreferrer" style="display:block;"><img src="https://www.arlequininspira.com/Firma/lucas/p03.png" width="215" height="46" alt="WhatsApp: +54 9 11 5570-6893" style="display:block;border:0;"></a></td><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/lucas/p04.png" width="30" height="46" alt="" style="display:block;border:0;"></td></tr>
<tr><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/lucas/p05.png" width="45" height="54" alt="" style="display:block;border:0;"></td><td style="padding:0;vertical-align:top;"><a href="mailto:lucas@arlequin.com.ar" style="display:block;"><img src="https://www.arlequininspira.com/Firma/lucas/p06.png" width="215" height="54" alt="Correo: lucas@arlequin.com.ar" style="display:block;border:0;"></a></td><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/lucas/p07.png" width="30" height="54" alt="" style="display:block;border:0;"></td></tr>
<tr><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/lucas/p08.png" width="45" height="60" alt="" style="display:block;border:0;"></td><td style="padding:0;vertical-align:top;"><a href="https://www.arlequin.com.ar/" target="_blank" rel="noopener noreferrer" style="display:block;"><img src="https://www.arlequininspira.com/Firma/lucas/p09.png" width="215" height="60" alt="Arlequín: www.arlequin.com.ar" style="display:block;border:0;"></a></td><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/lucas/p10.png" width="30" height="60" alt="" style="display:block;border:0;"></td></tr>
<tr><td colspan="3" style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/lucas/p11.png" width="290" height="40" alt="" style="display:block;border:0;"></td></tr>
</table>
</td>
<td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/lucas/p12.png" width="260" height="300" alt="" style="display:block;border:0;"></td>
</tr>
</table>
$sig$,
    signature_image_url = '',
    signature_text = '',
    signature_enabled = true
where address = 'lucas@arlequin.com.ar';

update public.mailboxes
set signature_html = $sig$
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-spacing:0;font-size:0;line-height:0;">
<tr>
<td style="padding:0;vertical-align:top;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-spacing:0;font-size:0;line-height:0;">
<tr><td colspan="3" style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/ariel/p01.png" width="290" height="100" alt="Ariel González, fundador y gerente de desarrollo" style="display:block;border:0;"></td></tr>
<tr><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/ariel/p02.png" width="45" height="46" alt="" style="display:block;border:0;"></td><td style="padding:0;vertical-align:top;"><a href="https://wa.me/5491155706893" target="_blank" rel="noopener noreferrer" style="display:block;"><img src="https://www.arlequininspira.com/Firma/ariel/p03.png" width="215" height="46" alt="WhatsApp: +54 9 11 5570-6893" style="display:block;border:0;"></a></td><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/ariel/p04.png" width="30" height="46" alt="" style="display:block;border:0;"></td></tr>
<tr><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/ariel/p05.png" width="45" height="54" alt="" style="display:block;border:0;"></td><td style="padding:0;vertical-align:top;"><a href="mailto:ariel@arlequin.com.ar" style="display:block;"><img src="https://www.arlequininspira.com/Firma/ariel/p06.png" width="215" height="54" alt="Correo: ariel@arlequin.com.ar" style="display:block;border:0;"></a></td><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/ariel/p07.png" width="30" height="54" alt="" style="display:block;border:0;"></td></tr>
<tr><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/ariel/p08.png" width="45" height="60" alt="" style="display:block;border:0;"></td><td style="padding:0;vertical-align:top;"><a href="https://www.arlequin.com.ar/" target="_blank" rel="noopener noreferrer" style="display:block;"><img src="https://www.arlequininspira.com/Firma/ariel/p09.png" width="215" height="60" alt="Arlequín: www.arlequin.com.ar" style="display:block;border:0;"></a></td><td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/ariel/p10.png" width="30" height="60" alt="" style="display:block;border:0;"></td></tr>
<tr><td colspan="3" style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/ariel/p11.png" width="290" height="40" alt="" style="display:block;border:0;"></td></tr>
</table>
</td>
<td style="padding:0;vertical-align:top;"><img src="https://www.arlequininspira.com/Firma/ariel/p12.png" width="260" height="300" alt="" style="display:block;border:0;"></td>
</tr>
</table>
$sig$,
    signature_image_url = '',
    signature_text = '',
    signature_enabled = true
where address = 'ariel@arlequin.com.ar';
