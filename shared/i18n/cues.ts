/**
 * Spanish → English cues for the parts of the game that work by English keywords: the scripted
 * characters (server/npc/offline.ts), the diagnosis check of the debrief and the ECG reading.
 *
 * This is not a translator. It swaps the clinical words and the small words that decide meaning
 * (not, or, before, stop) for the English ones those rules look for, and leaves the rest as it
 * is. A word it doesn't know leads to "please specify", never to a different order.
 */
import es from './es.json';
import { ORDERS } from '../catalog';

/** lower case, no accents (ñ becomes n) */
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** [Spanish, as a pattern over plain text; English] */
const CUES: [string, string][] = [
  // ── doubt, denial, stopping: these decide whether an order may be carried out ──
  ['no|ni|nunca|tampoco', 'not'],
  ['no (?:hace falta|es necesari[oa]|son necesari[oa]s|necesita[s]?|se necesita|precisa|requiere)', 'not needed'],
  ['no (?:esta rot[oa]|hay nada roto|se ha roto)', 'not broken'],
  ['(?:sin|no hay|no tiene|no hay ninguna) fractura', 'no fracture'],
  ['(?:sin|no hace falta|no necesita|no requiere|no es necesaria) (?:una |la |ninguna )?(?:radiografia|placa|rx)', 'no x-ray not needed'],
  ['(?:sin|no hace falta|no necesita|no requiere|no es necesaria) (?:una |la |ninguna )?(?:resonancia|rm)', 'no mri not needed'],
  ['sin (?:elevacion del st|scacest|iamcest)', 'no stemi'],
  ['sin', 'without'],
  ['o|u|o bien', 'or'],
  ['salvo|excepto|a menos que|a no ser que', 'unless'],
  ['en vez de|en lugar de|mejor que', 'instead'],
  ['para(?= *(?:[!.,]|$))|(?:para|deja|deje|dejar|pare) de|no sigas|interrump(?:e|a|ir)|retir(?:a|e|ar)|quit(?:a|ar|ale|aselo|asela)|cancel(?:a|e|ar)|alto|deten(?:te|ga|gase|lo|la)?|para(?:lo|la|d)|pare(?:lo|la)?|suspend(?:e|a|elo|ela|alo|ala)|esper(?:a|e|ate|ese)|un momento|quiet[oa]', 'stop'],
  ['para (?:el|la|esa|ese|eso|esta|este|esto) (?=infusion|medicacion|medicamento|farmaco|antibiotico|perfusion|bomba|goteo)', 'stop '],
  ['(?:paciente|persona) (?:equivocad[oa]|incorrect[oa])', 'wrong patient'],
  ['equivocad[oa]|incorrect[oa]|te equivocas|se equivoca|error', 'wrong'],
  ['no es (?:suy[oa]|para (?:el|ella|este|esta)|de (?:el|ella))', 'not his'],
  ['(?:que|cual) paciente', 'which patient'],
  ['pulsera|brazalete', 'wristband'],
  ['fecha de nacimiento', 'dob date of birth'],
  ['identificacion|identidad|identificadores', 'identification'],
  ['ya (?=se|le|la|lo|ha|has|han|esta|estan|pusi|dist|dieron|administr)', 'already '],
  ['(?:le|se lo|se la|se le)? ?(?:has|ha|han) (?:dado|puesto|administrado|pasado)|(?:le|se lo|se la) (?:diste|pusiste|dieron|pusieron)', 'been given'],
  ['estado|situacion|novedades', 'status'],

  // ── orders ──
  ['adminis?tr(?:a|e|ar|en|as|ale|ele|arle|emos|alo|ela)|da(?:le|dle|r|rle|me|selo|sela)|de(?:le|mos|mosle)|p[oó]n(?:le|er|erle|ga|gale|gan|gas|emos|dle|gamos|gamosle|selo|sela)?|inyect(?:a|e|ale|ele|ar|arle)|pas(?:ale|arle|ele)|trat(?:a|ar|ale|arlo|arla)', 'give'],
  ['inici(?:a|e|ar|ale|emos|amos)|empie(?:za|ce|zale)|empez(?:ar|amos|emos)|comienz(?:a|e)|comenz(?:ar|amos)|arranc(?:a|ar)', 'start'],
  ['sac(?:a|ar|ale|arle)|saqu(?:e|en|ele|emos)|extra(?:e|er|ele|erle|iga|igan|igale|igamos)|tom(?:ale|arle|ar)|recog(?:e|er)|cog(?:e|er|ele|erle)', 'draw'],
  ['pid(?:e|a|ele|an|o|amos)|ped(?:ir|irle|imos)|solicit(?:a|e|ar|amos|o)|prescrib(?:e|ir|o)|indi(?:ca|car|que|quen|quele)', 'order'],
  ['haz(?:le|me)?|hag(?:a|ale|an|amos|amosle)|hac(?:er|erle|ed|emos)|realiz(?:a|ar|ale|amos)', 'do'],
  ['envi(?:a|ar|e|eme|ale)|mand(?:a|ar|e|eme|ale)', 'send'],
  ['repit(?:e|a|ele)|repet(?:ir|irle|imos)|revis(?:a|e|ar)|comprueb(?:a|e)|comprobar|control(?:a|ar)|vuelv(?:e|a) a (?:tomar|medir|sacar)', 'recheck'],
  ['mid(?:e|a|ele|ale)|med(?:ir|irle)', 'measure'],
  ['quier(?:o|e|es)|quisiera|necesit(?:o|a|amos|as)|me gustaria', 'want'],
  ['por favor|porfa', 'please'],
  ['pued(?:e|es|en) |podria[sn]? ', 'can you '],
  ['analisis|analitica[s]?|pruebas|laboratorios?|examenes', 'labs test'],
  ['nivel(?:es)?', 'level'],

  // ── place and person ──
  ['cama|box|cubiculo|camilla', 'bed'],
  ['(?:a|en|de|para|al|del) ?(?:la |el )?(?:cama|box|cubiculo|camilla)', 'for bed'],
  ['reanimacion|sala de criticos|reani', 'resus'],
  ['consulta rapida|via rapida|area rapida|triaje rapido', 'fast track'],
  ['pasillo', 'hall'],
  ['habitacion|cuarto', 'room'],
  ['paciente', 'patient'],
  ['senor(?:a|ita)?|sr|sra|srta|don|dona', 'mr'],
  ['para', 'for'],
  ['y|e|ademas|tambien|junto con', 'and'],
  ['luego|despues|a continuacion', 'then'],
  ['mas', 'plus'],
  ['primero|en primer lugar', 'first'],
  ['antes(?: de[l]?)?(?: que)?', 'before'],
  ['antes de(?:l| el| la| los)? (?:antibioticos?|ceftriaxona|meropenem|ertapenem|cefepima?|vancomicina|piperacilina ?[-/y]? ?tazobactam)', 'first'],
  ['con', 'with'], ['de|del', 'of'], ['al|a', 'to'], ['el|la|los|las', 'the'], ['por|mediante|via|a traves de', 'by'],
  ['un|una', '1'], ['unos|unas', 'some'], ['dos', '2'], ['tres', '3'], ['cuatro', '4'], ['cinco', '5'], ['seis', '6'],

  // ── routes and devices ──
  ['(?:por )?(?:via )?(?:intravenos[oa]|endovenos[oa])|(?:por |en )(?:la )?vena|ev', 'iv'],
  ['(?:por )?(?:via )?intramuscular', 'im'],
  ['(?:por )?(?:via )?oral|por (?:la )?boca|vo', 'po'],
  ['(?:por )?(?:via )?(?:sublingual)|debajo de la lengua|bajo la lengua', 'sl'],
  ['(?:por )?(?:via )?subcutane[oa]', 'sc'],
  ['(?:por )?(?:via )?rectal|supositorio', 'pr'],
  ['(?:por )?(?:via )?intranasal', 'intranasal'],
  ['nebulizad[oa]|nebulizador|nebulizacion|inhalad[oa]', 'nebulized'],
  ['topic[oa]|parche|transdermic[oa]', 'topical'],
  ['sonda nasogastrica|sng|sonda de alimentacion', 'ng'],
  ['intrarticular|intraarticular', 'intraarticular'],
  ['epidural|intratecal', 'intrathecal'], ['intraose[oa]', 'intraosseous'],
  ['(?:canaliza(?:r|le)?|coge(?:r|le)?|abr(?:e|ir|ele)|pon(?:er|le)?|coloca(?:r|le)?)? ?(?:una |un |dos |2 )?(?:via periferica|vias perifericas|vias|via venosa|acceso venoso|accesos venosos|acceso intravenoso|via)', 'place iv access'],
  ['gafas nasales|canula nasal|gafitas|puntas nasales|canulas nasales|lentillas nasales|bigotera', 'nasal cannula'],
  ['mascarilla (?:con |de )?reservorio|reservorio|mascarilla de no reinhalacion|mascara (?:con |de )?reservorio', 'nonrebreather'],
  ['mascarilla venturi|ventimask', 'venturi mask'], ['mascarilla|mascara', 'mask'],
  ['oxigeno', 'oxygen'],
  ['bomba|infusion|perfusion|goteo', 'infusion'], ['bolo', 'bolus'],
  ['litros?|lts?', 'l'], ['mililitros?|cc', 'ml'], ['miligramos?', 'mg'], ['microgramos?', 'mcg'], ['gramos?|gr', 'g'], ['unidades', 'units'],

  // ── tests and nursing care ──
  ['hemocultivos?|cultivos? de sangre|cultivos', 'blood cultures'],
  ['urocultivos?|cultivo de orina', 'urine culture'],
  ['hemograma(?: completo)?|biometria hematica|recuento sanguineo|cuadro hematico', 'cbc'],
  ['perfil metabolico completo', 'comprehensive metabolic panel'],
  ['perfil metabolico basico|bioquimica|electrolitos|ionograma|quimica sanguinea', 'bmp'],
  ['perfil hepatico|pruebas hepaticas|funcion hepatica|hepatograma', 'lft'],
  ['lactato|acido lactico', 'lactate'], ['troponinas?(?: t)?', 'troponin'], ['lipasa', 'lipase'], ['dimero d', 'd-dimer'],
  ['coagulacion|coagulograma|tiempos de coagulacion', 'coagulation'], ['gasometria(?: venosa)?|gases venosos', 'vbg'],
  ['procalcitonina', 'procalcitonin'], ['proteina c reactiva|pcr', 'crp'], ['vsg|velocidad de sedimentacion', 'esr'],
  ['(?:analisis|sedimento|examen|sistematico|uroanalisis|parcial) ?(?:general )?(?:y sedimento )?(?:de )?orina|uroanalisis', 'urinalysis'],
  ['prueba de embarazo|test de embarazo|subunidad beta', 'pregnancy test'],
  ['grupo (?:sanguineo|y rh)|pruebas cruzadas|grupo y escrutinio', 'type and screen'],
  ['hormona tiroidea|perfil tiroideo|funcion tiroidea', 'tsh thyroid'],
  ['hemoglobina glicosilada|hemoglobina glucosilada|hba1c', 'a1c'], ['perfil lipidico', 'lipid panel'],
  ['alcoholemia', 'etoh'], ['toxicos en orina|toxicologico', 'urine drug screen'],
  ['glucemia capilar|glucemia|glicemia|glucometria|dextrostix|hemoglucotest|glucosa capilar', 'blood sugar'], ['glucosa', 'glucose'],
  ['electrocardiograma|electro|ecg|ekg', 'ecg'], ['derivaciones derechas|v4r', 'right-sided ecg'],
  ['signos vitales|constantes(?: vitales)?', 'vitals'], ['temperatura', 'temperature'],
  ['monitor(?:iza(?:r|le|cion)?|izalo|izala)?(?: cardiac[oa])?|telemetria', 'monitor'],
  ['en ayunas|ayunas|ayuno|nada por boca|nada por via oral|dieta absoluta', 'npo nothing by mouth'],
  ['no (?:puede |debe )?(?:comer|coma|comas)(?: (?:ni|o) (?:beber|beba|bebas|tomar))?(?: nada)?', 'not eat nothing to eat'],
  ['sonda(?: vesical| urinaria| foley)?', 'foley catheter'], ['ecografia vesical|ultrasonido vesical|residuo postmiccional|residuo posmiccional', 'bladder scan'],
  ['hielo(?: y elevacion)?', 'ice'], ['tobillera|ferula neumatica', 'ankle brace'], ['muletas', 'crutches'],

  // ── medicines ──
  ['aspirina|acido acetilsalicilico|aas', 'aspirin'], ['nitroglicerina(?: sublingual)?|nitro|cafinitrina', 'nitroglycerin'],
  ['heparina', 'heparin'], ['enoxaparina', 'enoxaparin'], ['atorvastatina', 'atorvastatin'], ['estatinas?', 'statin'],
  ['betabloqueantes?|beta bloqueantes?|betabloqueadores?', 'beta blocker'], ['amiodarona', 'amiodarone'], ['apixaban', 'apixaban'],
  ['morfina|cloruro morfico', 'morphine'], ['fentanilo', 'fentanyl'], ['hidromorfona', 'hydromorphone'],
  ['paracetamol|acetaminofen', 'paracetamol'], ['ibuprofeno', 'ibuprofen'], ['ketorolaco', 'ketorolac'], ['antiinflamatorios?|aines?', 'nsaid'],
  ['suero(?: salino| fisiologico)?|salino|solucion (?:salina|fisiologica)|fisiologico', 'saline'], ['cristaloides', 'crystalloid'],
  ['ringer(?: lactato)?|lactato de ringer|hartmann', 'hartmann'], ['sueroterapia|liquidos|fluidos', 'fluids'],
  ['ceftriaxona', 'ceftriaxone'], ['cefepim[ae]?', 'cefepime'], ['piperacilina ?[-/y]? ?tazobactam|piptazo', 'pip tazo'], ['vancomicina', 'vancomycin'],
  ['metronidazol', 'metronidazole'], ['cefoxitina', 'cefoxitin'], ['ampicilina ?[-/y]? ?sulbactam', 'unasyn'], ['ciprofloxacin[oa]', 'ciprofloxacin'],
  ['meropenem', 'meropenem'], ['antibioticos?', 'antibiotic'], ['noradrenalina|norepinefrina', 'norepinephrine'], ['vasopresor(?:es)?', 'vasopressor'],
  ['adrenalina|epinefrina', 'epinephrine'], ['pantoprazol', 'pantoprazole'], ['difenhidramina', 'diphenhydramine'], ['antitetanica|vacuna del tetanos', 'tetanus'],
  ['sulfato de magnesio|magnesio', 'magnesium sulfate'], ['metilprednisolona', 'methylprednisolone'], ['tiamina', 'thiamine'], ['furosemida', 'furosemide'],
  ['cefazolina', 'cefazolin'], ['azitromicina', 'azithromycin'], ['nitrofurantoina', 'nitrofurantoin'], ['cefalexina', 'cephalexin'], ['valaciclovir', 'valacyclovir'], ['doxiciclina', 'doxycycline'],
  ['levotiroxina', 'levothyroxine thyroid'], ['oxibutinina', 'oxybutynin'], ['insulina', 'insulin'], ['metformina', 'metformin'], ['cortico(?:ides|steroides)?|prednisona', 'steroid prednisone'],
  ['viagra|sildenafil[o]?|pastillas? para la (?:ereccion|potencia)|disfuncion erectil|ereccion|cialis|tadalafil[o]?|la pastilla azul', 'viagra sildenafil erectile'],

  // ── greetings and the consultation ──
  ['hola|buenas|buen dia|que tal', 'hello'], ['buenos dias', 'good morning'], ['buenas tardes', 'good afternoon'], ['buenas noches', 'good evening'],
  ['(?:soy|me llamo) (?:el |la )?(?:dr|dra|doctora?)', 'i am dr'], ['me llamo|mi nombre es', 'my name is'],
  ['que (?:le|te) (?:trae|ocurre|sucede|pasa)|en que (?:le|te|lo|la) puedo ayudar|cuent(?:e|a)me', 'what happened'],
  ['que (?:le |te )?(?:paso|ocurrio|sucedio|ha pasado)|como (?:fue|ocurrio|paso|se lo hizo|te lo hiciste|sucedio)', 'what happened mechanism how'],
  ['desde cuando|cuando (?:empezo|comenzo|inicio)|cuando', 'when start onset'], ['cuanto tiempo|hace cuanto|cuanto hace', 'how long duration when'],
  ['empez(?:o|aron)|comenz(?:o|aron)|inicio', 'start onset'], ['de repente|de golpe|subit[oa]', 'sudden onset'],
  ['donde le duele|donde te duele|donde duele', 'where does it hurt pain location'], ['donde', 'where'],
  ['qu[e]|cual(?:es)?', 'what'], ['por ?que', 'why'], ['como', 'how'], ['quien', 'who'], ['cuant[oa]s?', 'how much'],
  ['cuando (?:comio|comiste)(?: algo)?(?: por)? ultima vez', 'last ate last meal'],
  ['(?:se (?:le )?ha )?(?:movido|movio|cambiado de (?:sitio|lugar)|desplazado)', 'move radiate spread'],
  ['del (?:1|uno|0|cero) al (?:10|diez)|que tan fuerte|intensidad', 'severity scale'],
  ['dolor(?:es)?|duel(?:e|en)|dolia|molestias?', 'pain hurt'], ['dolor (?:en el|de|toracico) ?pecho|dolor toracico|opresion(?: en el pecho)?', 'chest pain pressure'],
  ['se (?:le )?(?:va|corre|extiende|irradia|mueve)|irradi(?:a|ado|acion)', 'radiate spread'],
  ['empeora|peor|agrava', 'worse'], ['mejora|alivia|mejor|calma', 'better'],
  ['al respirar|respira(?:r|cion)?|aire|ahog(?:o|a|arse|ado)|disnea|falta (?:el |de )?aire', 'breath breathing'],
  ['pecho|torax', 'chest'], ['brazos?', 'arm'], ['mandibula', 'jaw'], ['espalda', 'back'], ['cabeza', 'head'], ['cuello', 'neck'], ['costado|flanco', 'side flank'],
  ['barriga|abdomen|vientre|panza|tripa|estomago', 'abdomen stomach belly'], ['piernas?', 'leg'], ['pies?', 'foot'], ['tobillos?', 'ankle'], ['rodillas?', 'knee'], ['pantorrillas?', 'calf'],
  ['hombros?', 'shoulder'], ['manos?', 'hand'], ['dedos', 'toes'], ['ojos?', 'eye'], ['oidos?|orejas?', 'ear'], ['garganta', 'throat'], ['nariz', 'nose'], ['boca', 'mouth'], ['piel', 'skin'],
  ['sud(?:a|ar|ando|o|or|oracion)', 'sweat diaphoresis'], ['nauseas?|ganas de vomitar', 'nausea sick'], ['vomit(?:o|a|ar|ado|os|aste)|devuelto', 'vomit throw up'],
  ['fiebre|calentura', 'fever'], ['escalofrios?|tiritona|tirit(?:a|aba|ones)', 'chills fever shiver'], ['tos|tose|toser', 'cough'], ['esputo|flema', 'sputum'],
  ['mare(?:o|os|ado|ada|a|arse)|vertigo', 'dizzy lightheaded'], ['desmay(?:o|ado|ada|arse|aste|os)|sincope|perdio el conocimiento|perdida de conocimiento', 'faint syncope blackout'],
  ['palpitaciones|latidos?|taquicardia', 'palpitation heart'], ['corazon|cardiac[oa]s?', 'heart'], ['infartos?', 'heart attack'],
  ['chasquido|crujido|crujio|trono', 'pop crack'], ['apoyar(?:lo|la)?|cargar (?:el )?peso|pis(?:ar|a)|camin(?:ar|a|o|aba)|and(?:ar|a)', 'walk weight step'],
  ['hinchaz(?:on|ones)|hinchad[oa]s?|inflamad[oa]|edema', 'swelling'], ['hormigueos?|cosquilleo', 'tingl numb'], ['adormecid[oa]|entumecid[oa]|entumecimiento|sensibilidad', 'numb sensation'],
  ['debilidad|debil|fuerza', 'weak weakness'], ['cansancio|cansad[oa]|fatiga', 'tired fatigue'],
  ['ant(?:es|eriormente)|previ(?:o|a|os|as|amente)|otra vez|alguna vez|anterior(?:es)?', 'before previous'], ['lesion(?:es)?|golpe(?:s|o|ado|aste)?', 'injury hit trauma'], ['ca(?:ida|idas|yo|iste|er)', 'fall'],
  ['alergi(?:a|as|co|ca)', 'allergy allergies allergic'], ['penicilina', 'penicillin'],
  ['medicament(?:o|os|osa)|medicinas?|medicacion|pastillas?|remedios?|farmacos?|tratamientos?', 'medication medicine meds pills'],
  ['otr(?:a|as|o|os) (?:pastillas?|medicamentos?|medicinas?)|de vez en cuando|ocasional(?:es|mente)?', 'other medications other pills anything else'],
  ['tom(?:a|as|o|ado|aste|ando)', 'take taken tried'],
  ['anticoagulantes?|sintrom|warfarina', 'blood thinner anticoag'], ['enfermedades|enfermedad|antecedentes(?: medicos| personales)?|problemas de salud|padece', 'medical history conditions problems illness'],
  ['diabetes|azucar', 'diabetes sugar'], ['hipertension|tension(?: alta| arterial)?|presion(?: alta| arterial)?', 'blood pressure hypertension'], ['colesterol', 'cholesterol'], ['tiroides', 'thyroid'],
  ['cirugias?|operaciones|operacion|operad[oa]|operaron|operarla|operarlo|quirofano|quirurgic[oa]', 'surgery operation'], ['ulceras?', 'ulcer'], ['rinon(?:es)?|renal(?:es)?', 'kidney'],
  ['sangr(?:ado|a|ados|ar|ando)|hemorragias?', 'bleed bleeding blood'], ['sangre', 'blood'], ['coagulos?|trombos?', 'clot'], ['ictus|derrame(?: cerebral)?|embolia cerebral|(?:evento|accidente|ataque|enfermedad) (?:vascular cerebral|cerebro ?vascular)|ataque cerebral|infarto cerebral|evc|acv|ecv', 'stroke'], ['convulsion(?:es)?', 'seizure'],
  ['fum(?:a|as|ar|o|ador|adora|aba)|tabaco|cigarr(?:o|os|illos)', 'smok smoke tobacco'], ['alcohol|cerveza|vino', 'alcohol drink'], ['drogas?|cocaina|marihuana', 'drug drugs cocaine'], ['cafe|cafeina', 'coffee caffeine'],
  ['trabaj(?:o|a|as)|ocupacion|se dedica|profesion', 'work job occupation'], ['vive|vives|con quien vive', 'live alone home'], ['casa', 'home'], ['deportes?|juega|jugar|torneo|partido', 'sport play'],
  ['famili(?:a|ar|ares)', 'family'], ['padres?|papa', 'father dad family'], ['madre|mama', 'mother mom family'], ['herman[oa]s?', 'brother family'],
  ['orin(?:a|ar|as)|orines|mear|hacer pis|pis', 'urine pee urinate'], ['escozor|ardor|arde|quema(?:zon)?', 'burn burning'], ['vejiga', 'bladder'], ['infeccion(?:es)?', 'infection'],
  ['diarrea', 'diarrhea stool'], ['deposicion(?:es)?|heces|evacuar|defecar|del vientre|ir al bano|estrenimiento', 'stool bowel'], ['bano', 'bathroom'],
  ['regla|menstruacion|periodo|ultima regla|fur', 'period lmp cycle last period'], ['embaraz(?:o|ada|os)', 'pregnant pregnancy'],
  ['anticoncepti(?:vos?|on)|anticoncepcion|preservativos?|condon(?:es)?|proteccion|metodo', 'contraception birth control condom protection'],
  ['relaciones(?: sexuales)?|vida sexual|sexual(?:es|mente)?|pareja|novio|novia', 'sexual partner sex'], ['flujo|secrecion', 'discharge vaginal'],
  ['apetito|hambre', 'appetite'], ['ultim[oa] (?:vez que comi(?:o|ste)|comida|que comi(?:o|ste))|a que hora comi(?:o|ste)', 'last ate last meal eat last'], ['com(?:er|ido|io|iste|e|ida)', 'eat ate food'], ['beb(?:er|e|es|ido|io|a|iste)', 'drink'],
  ['prueba de esfuerzo|ergometria', 'stress test'], ['cateterismo|coronariografia|cateter', 'catheter cath angiogram'], ['stent', 'stent'],
  ['peso|adelgazad[oa]|kilos', 'weight'], ['tembl(?:or|ores|oroso)', 'tremor'], ['habitual(?:mente)?|normal(?:mente)?|basal', 'baseline normal usual'], ['memoria|confus[oa]|confusion|desorientad[oa]', 'confused confusion memory'],
  ['voluntades(?: anticipadas)?|testamento vital|respirador|ventilador|reanimar(?:la|lo)?|intubar(?:la|lo)?|instrucciones previas|que querria', 'advance directive living will code status wishes'],
  ['viaj(?:e|es|ado)', 'travel'], ['vacunas?', 'vaccine'], ['tetanos', 'tetanus'], ['resonancia(?: magnetica)?', 'mri'], ['radiografias?|placas?', 'x-ray'], ['cultivo', 'culture'], ['informes?|registros|historial|copia', 'records copy'], ['fax', 'fax'],
  ['resistente', 'resistant'], ['creatinina', 'creatinine'],

  // ── explaining ──
  ['sal(?:ir|ga|te|gase)(?: un momento| fuera)?|dej(?:e|a|en)nos (?:a solas|solos)|a solas|en privado|privacidad|esper(?:e|a|ar) (?:fuera|afuera)|un momento a solas', 'step out privacy'],
  ['consentimiento|de acuerdo|acepta', 'consent agree'], ['procedimiento|intervencion', 'procedure'],
  ['ataque al corazon', 'heart attack'], ['arteria', 'artery'], ['obstruid[oa]|tapad[oa]|bloquead[oa]', 'blocked'],
  ['(?:vuelva|vuelve|regrese|volver|regresar|acuda) (?:a urgencias |de nuevo |aqui )?si', 'come back return if'], ['no puede (?:caminar|andar|apoyar)', 'cannot walk'], ['revision|seguimiento|control ambulatorio', 'follow up'],
  ['(?:volver|vuelta|regresar|regreso) (?:a|al) (?:jugar|deporte|cancha|baloncesto|basquetbol|basquet)', 'return to play sport'], ['ejercicios?|rehabilitacion|movilizacion|mover(?:lo)?', 'exercise move early'], ['semanas?', 'weeks'], ['dias', 'days'], ['horas', 'hours'],

  // ── diagnoses ──
  ['esguince (?:lateral )?(?:de[l]? )?tobillo(?: derecho)?|torcedura (?:de[l]? )?tobillo', 'ankle sprain'], ['esguince|torcedura', 'sprain'],
  ['apendicitis(?: aguda)?', 'acute appendicitis'], ['dolor abdominal', 'abdominal pain'], ['fosa iliaca derecha|fid', 'right lower quadrant rlq'],
  ['(?:infarto|iam|sca) (?:agudo )?(?:de miocardio )?(?:con elevacion (?:del )?(?:segmento )?st|cest)|iamcest|scacest', 'stemi st elevation myocardial infarction acute mi'],
  ['infarto (?:agudo )?(?:de miocardio )?inferior|iam inferior|(?:iamcest|scacest) inferior', 'inferior stemi inferior mi acute mi'],
  ['infarto agudo de miocardio|iam', 'acute mi myocardial infarction'], ['ventriculo derecho|del vd', 'right ventricular rv'],
  ['elevacion (?:del )?(?:segmento )?st|supradesnivel(?: del)?(?: segmento)? st|st elevado', 'st elevation'], ['descenso (?:del )?(?:segmento )?st|infradesnivel(?: del)?(?: segmento)? st', 'st depression'], ['inferior(?:es)?', 'inferior'], ['isquemia', 'ischemia'],
  ['fibrilacion auricular|fa|acfa', 'atrial fibrillation'], ['respuesta ventricular rapida|rvr', 'rapid ventricular response rvr'], ['irregularmente irregular', 'irregularly irregular'],
  ['flutter|aleteo(?: auricular)?', 'flutter'], ['taquicardia sinusal', 'sinus tachycardia'], ['ritmo sinusal|sinusal', 'sinus'], ['bradicardia', 'bradycardia'], ['qt (?:largo|prolongado|alargado)', 'long qt prolonged qt'], ['extrasistoles?', 'extrasystoles ectopy'], ['pericarditis', 'pericarditis'], ['onda t', 't wave'], ['difus[oa]', 'diffuse'], ['inespecific[oa]s?', 'nonspecific'], ['posterior', 'posterior'],
  ['hipertiroidismo|tirotoxicosis', 'hyperthyroidism thyrotoxicosis'], ['sepsis', 'sepsis'], ['urosepsis|sepsis (?:de origen )?(?:urinari[oa]|urologic[oa])', 'urosepsis sepsis'], ['shock septico|choque septico', 'septic shock'],
  ['pielonefritis(?: aguda)?', 'pyelonephritis'], ['infeccion (?:urinaria|del tracto urinario|de orina)|itu|ivu|cistitis', 'urinary tract infection uti'], ['delirium|delirio|sindrome confusional(?: agudo)?|cuadro confusional', 'delirium'],
  ['(?:lesion renal aguda|insuficiencia renal aguda|fracaso renal agudo|lra|ira|fra)', 'acute kidney injury aki'], ['neumonia', 'pneumonia'], ['insuficiencia cardiaca', 'heart failure'],
  ['embolia pulmonar|tromboembolismo pulmonar|tep', 'pulmonary embolism'], ['diseccion (?:de )?aort(?:a|ica)', 'aortic dissection'], ['embarazo ectopico|ectopico', 'ectopic pregnancy'], ['torsion ovarica', 'ovarian torsion'],
  ['litiasis (?:renal|ureteral)|colico (?:renal|nefritico)|calculos? renal(?:es)?|piedras? en el rinon', 'ureterolithiasis kidney stone'], ['colecistitis(?: aguda)?', 'acute cholecystitis'], ['pancreatitis(?: aguda)?', 'acute pancreatitis'], ['gastroenteritis', 'gastroenteritis'],
];

/** labels of the interface itself: a diagnosis or an order typed exactly as the game shows it */
const LABELS: [string, string][] = Object.entries(es as Record<string, string>)
  .filter(([en, to]) => !en.includes('{') && to.length > 5 && /^[A-Z]/.test(en) && en.split(' ').length <= 9 && !/[.!?…:]/.test(en))
  .map(([en, to]) => [plain(to), en.toLowerCase()]);

/** order names, also without their detail: "Lactato" for "Lactato, venoso" */
const ORDER_NAMES: [string, string][] = Object.values(ORDERS).flatMap((o): [string, string][] => {
  const to = (es as Record<string, string>)[o.name];
  if (!to) return [];
  return [[plain(to), o.name.toLowerCase()]];
});

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactLabel = new Map(LABELS);
const TABLE = [...CUES.map(([re, en]) => ({ re, en })), ...ORDER_NAMES.map(([to, en]) => ({ re: escapeRe(to), en }))];
const MATCHERS = TABLE.map(({ re, en }) => ({ re: new RegExp(`(?:${re})(?![a-z0-9])`, 'y'), en }));

/** The sentence with its Spanish cues in English, lower case and without accents. */
export function englishCues(text: string): string {
  const s = plain(text).replace(/[¿¡]/g, '');
  const whole = exactLabel.get(s.trim());
  if (whole) return whole;
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (!/[a-z0-9]/.test(s[i])) {
      out += s[i++];
      continue;
    }
    // the longest cue that starts at this word wins: "no hace falta" before "no"
    let best: { len: number; en: string } | null = null;
    for (const { re, en } of MATCHERS) {
      re.lastIndex = i;
      const m = re.exec(s);
      if (m && m[0].length > (best?.len ?? 0)) best = { len: m[0].length, en };
    }
    if (best) {
      out += best.en;
      i += best.len;
    } else {
      const word = /^[a-z0-9]+/.exec(s.slice(i))![0];
      out += word;
      i += word.length;
    }
  }
  return out;
}
