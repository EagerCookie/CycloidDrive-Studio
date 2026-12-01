/**
 * Экспортер геометрии в формат AutoCAD DXF (R12 / 2000 ASCII)
 * Поддерживает слои, дуги Bi-Arc (LWPOLYLINE с Bulge), сплайны NURBS (SPLINE),
 * классические полилинии (POLYLINE) и окружности (CIRCLE).
 */

/**
 * Внутренний построитель валидного DXF-документа (AC1015 AutoCAD 2000 или AC1009 R12)
 */
class DxfDocument {
  constructor(acadVer = "AC1015", layers = []) {
    this.acadVer = acadVer;
    this.layers = layers;
    this._handleCounter = 1;
    this._entities = "";
    this._minX = Infinity;
    this._minY = Infinity;
    this._maxX = -Infinity;
    this._maxY = -Infinity;

    // Резервируем базовые handle-идентификаторы для структуры AC1015
    if (this.isAc1015) {
      this.hRootDict = this.nextHandle();
      this.hAcadGroupDict = this.nextHandle();
      this.hPlotStyleDict = this.nextHandle();
      this.hPlotStyleNormal = this.nextHandle();

      this.hVportTable = this.nextHandle();
      this.hVportActive = this.nextHandle();

      this.hLtypeTable = this.nextHandle();
      this.hLtypeByBlock = this.nextHandle();
      this.hLtypeByLayer = this.nextHandle();
      this.hLtypeContinuous = this.nextHandle();

      this.hLayerTable = this.nextHandle();
      this.layerHandles = this.layers.map(() => this.nextHandle());

      this.hStyleTable = this.nextHandle();
      this.hStyleStandard = this.nextHandle();

      this.hViewTable = this.nextHandle();
      this.hUcsTable = this.nextHandle();

      this.hAppidTable = this.nextHandle();
      this.hAppidAcad = this.nextHandle();

      this.hDimstyleTable = this.nextHandle();
      this.hDimstyleStandard = this.nextHandle();

      this.hBrTable = this.nextHandle();
      this.hModelSpaceRec = this.nextHandle();
      this.hPaperSpaceRec = this.nextHandle();

      this.hMsBlock = this.nextHandle();
      this.hMsEndblk = this.nextHandle();
      this.hPsBlock = this.nextHandle();
      this.hPsEndblk = this.nextHandle();
    }
  }

  get isAc1015() {
    return this.acadVer === "AC1015";
  }

  nextHandle() {
    return (this._handleCounter++).toString(16).toUpperCase();
  }

  trackPoint(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < this._minX) this._minX = x;
    if (y < this._minY) this._minY = y;
    if (x > this._maxX) this._maxX = x;
    if (y > this._maxY) this._maxY = y;
  }

  addRawEntity(str) {
    this._entities += str;
  }

  addCircle(cx, cy, radius, layerName) {
    this.trackPoint(cx - radius, cy - radius);
    this.trackPoint(cx + radius, cy + radius);

    let s = "0\nCIRCLE\n";
    if (this.isAc1015) {
      s += `5\n${this.nextHandle()}\n`;
      s += `330\n${this.hModelSpaceRec}\n`;
      s += "100\nAcDbEntity\n";
      s += `8\n${layerName}\n`;
      s += "100\nAcDbCircle\n";
    } else {
      s += `8\n${layerName}\n`;
    }
    s += `10\n${cx.toFixed(4)}\n`;
    s += `20\n${cy.toFixed(4)}\n`;
    s += "30\n0.0\n";
    s += `40\n${radius.toFixed(4)}\n`;
    this._entities += s;
  }

  addLwPolyline(vertices, layerName, closed = true) {
    if (!vertices || vertices.length === 0) return;
    for (const v of vertices) {
      this.trackPoint(v.x, v.y);
    }

    if (!this.isAc1015) {
      // В режиме R12 используем классическую POLYLINE (поддерживает bulge 42 на VERTEX)
      this.addPolyline(vertices, layerName, closed);
      return;
    }

    let s = "0\nLWPOLYLINE\n";
    s += `5\n${this.nextHandle()}\n`;
    s += `330\n${this.hModelSpaceRec}\n`;
    s += "100\nAcDbEntity\n";
    s += `8\n${layerName}\n`;
    s += "100\nAcDbPolyline\n";
    s += `90\n${vertices.length}\n`;
    s += `70\n${closed ? 1 : 0}\n`;
    s += "43\n0.0\n";
    for (let i = 0; i < vertices.length; i++) {
      s += `10\n${vertices[i].x.toFixed(4)}\n`;
      s += `20\n${vertices[i].y.toFixed(4)}\n`;
      if (vertices[i].bulge && Math.abs(vertices[i].bulge) > 1e-6) {
        s += `42\n${vertices[i].bulge.toFixed(6)}\n`;
      }
    }
    this._entities += s;
  }

  addPolyline(points, layerName, closed = true) {
    if (!points || points.length === 0) return;
    for (const p of points) {
      this.trackPoint(p.x, p.y);
    }

    let s = "0\nPOLYLINE\n";
    if (this.isAc1015) {
      s += `5\n${this.nextHandle()}\n`;
      s += `330\n${this.hModelSpaceRec}\n`;
      s += "100\nAcDbEntity\n";
      s += `8\n${layerName}\n`;
      s += "100\nAcDb2dPolyline\n";
    } else {
      s += `8\n${layerName}\n`;
    }
    s += `66\n1\n70\n${closed ? 1 : 0}\n`;
    s += "10\n0.0\n20\n0.0\n30\n0.0\n";

    for (let i = 0; i < points.length; i++) {
      s += "0\nVERTEX\n";
      if (this.isAc1015) {
        s += `5\n${this.nextHandle()}\n`;
        s += `330\n${this.hModelSpaceRec}\n`;
        s += "100\nAcDbEntity\n";
        s += `8\n${layerName}\n`;
        s += "100\nAcDbVertex\n";
        s += "100\nAcDb2dVertex\n";
      } else {
        s += `8\n${layerName}\n`;
      }
      s += `10\n${points[i].x.toFixed(4)}\n`;
      s += `20\n${points[i].y.toFixed(4)}\n`;
      s += "30\n0.0\n";
      if (points[i].bulge && Math.abs(points[i].bulge) > 1e-6) {
        s += `42\n${points[i].bulge.toFixed(6)}\n`;
      }
    }

    s += "0\nSEQEND\n";
    if (this.isAc1015) {
      s += `5\n${this.nextHandle()}\n`;
      s += `330\n${this.hModelSpaceRec}\n`;
      s += "100\nAcDbEntity\n";
      s += `8\n${layerName}\n`;
    }
    this._entities += s;
  }

  addSpline(fitLoopPoints, controlPoints, knots, layerName) {
    if (!fitLoopPoints || fitLoopPoints.length === 0) return;
    for (const p of fitLoopPoints) {
      this.trackPoint(p.x, p.y);
    }

    let s = "0\nSPLINE\n";
    if (this.isAc1015) {
      s += `5\n${this.nextHandle()}\n`;
      s += `330\n${this.hModelSpaceRec}\n`;
      s += "100\nAcDbEntity\n";
      s += `8\n${layerName}\n`;
      s += "100\nAcDbSpline\n";
    } else {
      s += `8\n${layerName}\n`;
    }
    s += "210\n0.0\n220\n0.0\n230\n1.0\n";
    s += "70\n9\n"; // 1 (closed) + 8 (planar)
    s += "71\n3\n"; // Степень 3
    s += `72\n${knots.length}\n`;
    s += `73\n${controlPoints.length}\n`;
    s += `74\n${fitLoopPoints.length}\n`;
    s += "42\n0.0000001\n";
    s += "43\n0.0000001\n";
    s += "44\n0.0000000001\n";

    for (let i = 0; i < knots.length; i++) {
      s += `40\n${knots[i].toFixed(6)}\n`;
    }
    for (let i = 0; i < controlPoints.length; i++) {
      s += `10\n${controlPoints[i].x.toFixed(6)}\n`;
      s += `20\n${controlPoints[i].y.toFixed(6)}\n`;
      s += "30\n0.0\n";
    }
    for (let i = 0; i < fitLoopPoints.length; i++) {
      s += `11\n${fitLoopPoints[i].x.toFixed(6)}\n`;
      s += `21\n${fitLoopPoints[i].y.toFixed(6)}\n`;
      s += "31\n0.0\n";
    }
    this._entities += s;
  }

  _buildHeader() {
    const minX = Number.isFinite(this._minX) ? this._minX : 0.0;
    const minY = Number.isFinite(this._minY) ? this._minY : 0.0;
    const maxX = Number.isFinite(this._maxX) ? this._maxX : 100.0;
    const maxY = Number.isFinite(this._maxY) ? this._maxY : 100.0;

    let h = "0\nSECTION\n2\nHEADER\n";
    h += `9\n$ACADVER\n1\n${this.acadVer}\n`;

    if (this.isAc1015) {
      h += "9\n$DWGCODEPAGE\n3\nANSI_1252\n";
      h += "9\n$INSBASE\n10\n0.0\n20\n0.0\n30\n0.0\n";
      h += `9\n$EXTMIN\n10\n${minX.toFixed(4)}\n20\n${minY.toFixed(4)}\n30\n0.0\n`;
      h += `9\n$EXTMAX\n10\n${maxX.toFixed(4)}\n20\n${maxY.toFixed(4)}\n30\n0.0\n`;
      h += "9\n$MEASUREMENT\n70\n1\n"; // 1 = Metric
      h += "9\n$INSUNITS\n70\n4\n";    // 4 = Millimeters
      h += `9\n$HANDSEED\n5\n${this.nextHandle()}\n`;
    } else {
      h += `9\n$EXTMIN\n10\n${minX.toFixed(4)}\n20\n${minY.toFixed(4)}\n30\n0.0\n`;
      h += `9\n$EXTMAX\n10\n${maxX.toFixed(4)}\n20\n${maxY.toFixed(4)}\n30\n0.0\n`;
    }

    h += "0\nENDSEC\n";
    return h;
  }

  _buildClasses() {
    if (!this.isAc1015) return "";
    let c = "0\nSECTION\n2\nCLASSES\n";
    c += "0\nCLASS\n1\nACDBDICTIONARYWDFLT\n2\nAcDbDictionaryWithDefault\n3\nObjectDBX Classes\n90\n0\n280\n0\n281\n0\n";
    c += "0\nCLASS\n1\nACDBPLACEHOLDER\n2\nAcDbPlaceHolder\n3\nObjectDBX Classes\n90\n0\n280\n0\n281\n0\n";
    c += "0\nENDSEC\n";
    return c;
  }

  _buildTables() {
    if (!this.isAc1015) {
      let t = "0\nSECTION\n2\nTABLES\n";
      t += "0\nTABLE\n2\nLTYPE\n70\n1\n";
      t += "0\nLTYPE\n2\nCONTINUOUS\n70\n0\n3\nSolid line\n72\n65\n73\n0\n40\n0.0\n";
      t += "0\nENDTAB\n";
      t += `0\nTABLE\n2\nLAYER\n70\n${this.layers.length}\n`;
      for (const l of this.layers) {
        t += `0\nLAYER\n2\n${l.name}\n70\n0\n62\n${l.color}\n6\nCONTINUOUS\n`;
      }
      t += "0\nENDTAB\n0\nENDSEC\n";
      return t;
    }

    let t = "0\nSECTION\n2\nTABLES\n";

    // 1. VPORT
    t += `0\nTABLE\n2\nVPORT\n5\n${this.hVportTable}\n330\n0\n100\nAcDbSymbolTable\n70\n1\n`;
    t += `0\nVPORT\n5\n${this.hVportActive}\n330\n${this.hVportTable}\n100\nAcDbSymbolTableRecord\n100\nAcDbViewportTableRecord\n`;
    t += "2\n*ACTIVE\n70\n0\n10\n0.0\n20\n0.0\n11\n1.0\n21\n1.0\n12\n0.0\n22\n0.0\n";
    t += "13\n0.0\n23\n0.0\n14\n10.0\n24\n10.0\n15\n10.0\n25\n10.0\n";
    t += "16\n0.0\n26\n0.0\n36\n1.0\n17\n0.0\n27\n0.0\n37\n0.0\n";
    t += "40\n100.0\n41\n1.5\n42\n50.0\n43\n0.0\n44\n0.0\n50\n0.0\n51\n0.0\n";
    t += "71\n0\n72\n100\n73\n1\n74\n3\n75\n0\n76\n0\n77\n0\n78\n0\n";
    t += "0\nENDTAB\n";

    // 2. LTYPE
    t += `0\nTABLE\n2\nLTYPE\n5\n${this.hLtypeTable}\n330\n0\n100\nAcDbSymbolTable\n70\n3\n`;
    const ltypes = [
      { h: this.hLtypeByBlock, name: "ByBlock", desc: "" },
      { h: this.hLtypeByLayer, name: "ByLayer", desc: "" },
      { h: this.hLtypeContinuous, name: "Continuous", desc: "Solid line" }
    ];
    for (const lt of ltypes) {
      t += `0\nLTYPE\n5\n${lt.h}\n330\n${this.hLtypeTable}\n100\nAcDbSymbolTableRecord\n100\nAcDbLinetypeTableRecord\n`;
      t += `2\n${lt.name}\n70\n0\n3\n${lt.desc}\n72\n65\n73\n0\n40\n0.0\n`;
    }
    t += "0\nENDTAB\n";

    // 3. LAYER
    t += `0\nTABLE\n2\nLAYER\n5\n${this.hLayerTable}\n330\n0\n100\nAcDbSymbolTable\n70\n${this.layers.length}\n`;
    for (let i = 0; i < this.layers.length; i++) {
      const l = this.layers[i];
      t += `0\nLAYER\n5\n${this.layerHandles[i]}\n330\n${this.hLayerTable}\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n`;
      t += `2\n${l.name}\n70\n0\n62\n${l.color}\n6\nContinuous\n290\n1\n370\n-3\n390\n${this.hPlotStyleNormal}\n`;
    }
    t += "0\nENDTAB\n";

    // 4. STYLE
    t += `0\nTABLE\n2\nSTYLE\n5\n${this.hStyleTable}\n330\n0\n100\nAcDbSymbolTable\n70\n1\n`;
    t += `0\nSTYLE\n5\n${this.hStyleStandard}\n330\n${this.hStyleTable}\n100\nAcDbSymbolTableRecord\n100\nAcDbTextStyleTableRecord\n`;
    t += "2\nStandard\n70\n0\n40\n0.0\n41\n1.0\n50\n0.0\n71\n0\n42\n2.5\n3\ntxt\n4\n\n";
    t += "0\nENDTAB\n";

    // 5. VIEW
    t += `0\nTABLE\n2\nVIEW\n5\n${this.hViewTable}\n330\n0\n100\nAcDbSymbolTable\n70\n0\n0\nENDTAB\n`;

    // 6. UCS
    t += `0\nTABLE\n2\nUCS\n5\n${this.hUcsTable}\n330\n0\n100\nAcDbSymbolTable\n70\n0\n0\nENDTAB\n`;

    // 7. APPID
    t += `0\nTABLE\n2\nAPPID\n5\n${this.hAppidTable}\n330\n0\n100\nAcDbSymbolTable\n70\n1\n`;
    t += `0\nAPPID\n5\n${this.hAppidAcad}\n330\n${this.hAppidTable}\n100\nAcDbSymbolTableRecord\n100\nAcDbRegAppTableRecord\n`;
    t += "2\nACAD\n70\n0\n0\nENDTAB\n";

    // 8. DIMSTYLE (в AC1015 запись DIMSTYLE использует код 105 для handle)
    t += `0\nTABLE\n2\nDIMSTYLE\n5\n${this.hDimstyleTable}\n330\n0\n100\nAcDbSymbolTable\n70\n1\n100\nAcDbDimStyleTable\n71\n1\n`;
    t += `0\nDIMSTYLE\n105\n${this.hDimstyleStandard}\n330\n${this.hDimstyleTable}\n100\nAcDbSymbolTableRecord\n100\nAcDbDimStyleTableRecord\n`;
    t += `2\nStandard\n70\n0\n40\n1.0\n41\n2.5\n42\n0.625\n43\n3.75\n44\n1.25\n140\n2.5\n141\n2.5\n147\n0.625\n77\n0\n271\n2\n272\n2\n274\n2\n340\n${this.hStyleStandard}\n`;
    t += "0\nENDTAB\n";

    // 9. BLOCK_RECORD
    t += `0\nTABLE\n2\nBLOCK_RECORD\n5\n${this.hBrTable}\n330\n0\n100\nAcDbSymbolTable\n70\n2\n`;
    t += `0\nBLOCK_RECORD\n5\n${this.hModelSpaceRec}\n330\n${this.hBrTable}\n100\nAcDbSymbolTableRecord\n100\nAcDbBlockTableRecord\n2\n*Model_Space\n340\n0\n`;
    t += `0\nBLOCK_RECORD\n5\n${this.hPaperSpaceRec}\n330\n${this.hBrTable}\n100\nAcDbSymbolTableRecord\n100\nAcDbBlockTableRecord\n2\n*Paper_Space\n340\n0\n`;
    t += "0\nENDTAB\n";

    t += "0\nENDSEC\n";
    return t;
  }

  _buildBlocks() {
    if (!this.isAc1015) return "";
    let b = "0\nSECTION\n2\nBLOCKS\n";

    b += `0\nBLOCK\n5\n${this.hMsBlock}\n330\n${this.hModelSpaceRec}\n100\nAcDbEntity\n8\n0\n100\nAcDbBlockBegin\n`;
    b += "2\n*Model_Space\n70\n0\n10\n0.0\n20\n0.0\n30\n0.0\n3\n*Model_Space\n1\n\n";
    b += `0\nENDBLK\n5\n${this.hMsEndblk}\n330\n${this.hModelSpaceRec}\n100\nAcDbEntity\n8\n0\n100\nAcDbBlockEnd\n`;

    b += `0\nBLOCK\n5\n${this.hPsBlock}\n330\n${this.hPaperSpaceRec}\n100\nAcDbEntity\n67\n1\n8\n0\n100\nAcDbBlockBegin\n`;
    b += "2\n*Paper_Space\n70\n0\n10\n0.0\n20\n0.0\n30\n0.0\n3\n*Paper_Space\n1\n\n";
    b += `0\nENDBLK\n5\n${this.hPsEndblk}\n330\n${this.hPaperSpaceRec}\n100\nAcDbEntity\n67\n1\n8\n0\n100\nAcDbBlockEnd\n`;

    b += "0\nENDSEC\n";
    return b;
  }

  _buildObjects() {
    if (!this.isAc1015) return "";
    let o = "0\nSECTION\n2\nOBJECTS\n";

    o += `0\nDICTIONARY\n5\n${this.hRootDict}\n330\n0\n100\nAcDbDictionary\n281\n1\n`;
    o += `3\nACAD_GROUP\n350\n${this.hAcadGroupDict}\n`;
    o += `3\nACAD_PLOTSTYLENAME\n350\n${this.hPlotStyleDict}\n`;

    o += `0\nDICTIONARY\n5\n${this.hAcadGroupDict}\n330\n${this.hRootDict}\n100\nAcDbDictionary\n281\n1\n`;

    o += `0\nACDBDICTIONARYWDFLT\n5\n${this.hPlotStyleDict}\n330\n${this.hRootDict}\n100\nAcDbDictionary\n281\n1\n`;
    o += `3\nNormal\n350\n${this.hPlotStyleNormal}\n100\nAcDbDictionaryWithDefault\n340\n${this.hPlotStyleNormal}\n`;

    o += `0\nACDBPLACEHOLDER\n5\n${this.hPlotStyleNormal}\n330\n${this.hPlotStyleDict}\n`;

    o += "0\nENDSEC\n";
    return o;
  }

  toString() {
    const tables = this._buildTables();
    const blocks = this._buildBlocks();
    const entities = `0\nSECTION\n2\nENTITIES\n${this._entities}0\nENDSEC\n`;
    const objects = this._buildObjects();
    const classes = this._buildClasses();
    // HEADER строим последним, чтобы $HANDSEED был строго больше всех выданных handle
    const header = this._buildHeader();
    return `${header}${classes}${tables}${blocks}${entities}${objects}0\nEOF\n`;
  }
}

export class DxfExporter {
  /**
   * Сгенерировать DXF файл (AutoCAD R12 / 2000 ASCII)
   * Поддерживает три режима:
   * 1. 'assembly' (по умолчанию): Сборка CAD в зацеплении (статор в 0,0, Диск 1 на +E, Диск 2 на -E)
   * 2. 'disc_only': Только контур диска 1, центрированный в (0,0) для 3D-печати / ЧПУ
   * 3. 'sheet_layout': Раскладка всех деталей на плоскости без наложений
   * @param {Object} options
   */
  static generate(options) {
    const {
      discPoints,
      camBoreRadius = 10.5,
      carrierHoles = [],
      statorRollers = [],
      eccentric = null,
      E = 1.5,
      Z1 = 10,
      dualDisc = true,
      exportMode = "assembly", // 'assembly' | 'disc_only' | 'sheet_layout'
      includeDisc1 = true,
      includeDisc2 = true,
      includeBore = true,
      includeCarrierHoles = true,
      includeCarrierPins = true,
      carrierPinRadius = 2.5,
      carrierR = 17.0,
      carrierN = 6,
      includeStator = true,
      includeEccentric = true,
      R = 30.0,
      curveType = "biarc", // 'biarc' | 'spline' | 'polyline'
      biarcTolerance = 0.005 // допустимая погрешность аппроксимации дугами в мм
    } = options;

    // Для сплайнов (SPLINE) и легковесных полилиний (LWPOLYLINE с Bulge) используем AC1015 (AutoCAD 2000),
    // для чистой дискретной полилинии - AC1009 (AutoCAD R12).
    const acadVer = curveType === "polyline" ? "AC1009" : "AC1015";

    const layers = [
      { name: "0", color: 7 },                      // Белый
      { name: "STATOR_ROLLERS", color: 3 },         // Зеленый (ролики корпуса)
      { name: "STATOR_CENTER", color: 8 },          // Серый (осевые)
      { name: "CAM_DISC_1", color: 4 },             // Голубой (основной рабочий диск, сдвиг +E)
      { name: "CAM_DISC_2", color: 1 },             // Красный (второй диск в противофазе, сдвиг -E)
      { name: "BORE_HOLE", color: 6 },              // Пурпурный (отверстие подшипника)
      { name: "CARRIER_HOLES", color: 2 },          // Желтый (отверстия под пальцы в диске)
      { name: "CARRIER_PINS", color: 5 },           // Синий (пальцы выходного вала)
      { name: "MOTOR_SHAFT", color: 7 },            // Белый (отверстие вала двигателя)
      { name: "ECCENTRIC_CAM", color: 6 }           // Пурпурный (кулачки эксцентрика)
    ];

    const doc = new DxfDocument(acadVer, layers);

    if (exportMode === "disc_only") {
      // =========================================================================
      // РЕЖИМ 1: ТОЛЬКО ДИСК (ДЛЯ 3D-ПЕЧАТИ И ЧПУ)
      // Диск строго центрирован в (0,0) относительно своей оси вращения
      // =========================================================================
      if (discPoints && discPoints.length > 0) {
        this.emitDiscCurve(doc, discPoints, "CAM_DISC_1", curveType, biarcTolerance);
      }
      if (includeBore && camBoreRadius > 0) {
        doc.addCircle(0.0, 0.0, camBoreRadius, "BORE_HOLE");
      }
      if (includeCarrierHoles && carrierHoles.length > 0) {
        for (const h of carrierHoles) {
          doc.addCircle(h.x, h.y, h.radius, "CARRIER_HOLES");
        }
      }
    } else if (exportMode === "sheet_layout") {
      // =========================================================================
      // РЕЖИМ 2: РАСКЛАДКА ВСЕХ ДЕТАЛЕЙ НА ПЛОСКОСТИ (ДЛЯ ЛАЗЕРНОЙ РЕЗКИ / ПЕЧАТИ)
      // Детали разнесены по чертежу без наложений друг на друга
      // =========================================================================
      const spacing = Math.max(R * 2.6, 75);

      // Деталь 1: Диск 1 в (0, 0)
      if (discPoints && discPoints.length > 0) {
        this.emitDiscCurve(doc, discPoints, "CAM_DISC_1", curveType, biarcTolerance);
      }
      if (includeBore && camBoreRadius > 0) {
        doc.addCircle(0.0, 0.0, camBoreRadius, "BORE_HOLE");
      }
      if (includeCarrierHoles && carrierHoles.length > 0) {
        for (const h of carrierHoles) {
          doc.addCircle(h.x, h.y, h.radius, "CARRIER_HOLES");
        }
      }

      // Деталь 2: Диск 2 (если двухдисковый) в (+spacing, 0)
      // Зубья Диска 2 повернуты на 180° / Z1 относительно отверстий пальцев,
      // поэтому обе детали можно собирать лицевой стороной вперед без переворотов
      if (dualDisc && discPoints && discPoints.length > 0) {
        const phi = Math.PI / Z1;
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);
        const d2Pts = discPoints.map(p => ({
          x: (p.x * cosP - p.y * sinP) + spacing,
          y: p.x * sinP + p.y * cosP
        }));
        this.emitDiscCurve(doc, d2Pts, "CAM_DISC_2", curveType, biarcTolerance);
        if (includeBore && camBoreRadius > 0) {
          doc.addCircle(spacing, 0.0, camBoreRadius, "BORE_HOLE");
        }
        if (includeCarrierHoles && carrierHoles.length > 0) {
          for (const h of carrierHoles) {
            doc.addCircle(h.x + spacing, h.y, h.radius, "CARRIER_HOLES");
          }
        }
      }

      // Деталь 3: Ролики статора в (-spacing, 0)
      if (includeStator && statorRollers.length > 0) {
        for (const r of statorRollers) {
          doc.addCircle(r.x - spacing, r.y, r.radius, "STATOR_ROLLERS");
        }
        doc.addCircle(-spacing, 0, 1.5, "STATOR_CENTER");
      }

      // Деталь 4: Эксцентрик на вал в (0, +spacing)
      if (includeEccentric && eccentric) {
        this.emitEccentricCam(doc, eccentric, E, dualDisc, 0.0, spacing);
      }

      // Деталь 5: Пальцы водила в (0, -spacing)
      if (includeCarrierPins && carrierN > 0) {
        for (let i = 0; i < carrierN; i++) {
          const a = (2 * Math.PI * i) / carrierN;
          doc.addCircle(
            carrierR * Math.cos(a),
            carrierR * Math.sin(a) - spacing,
            carrierPinRadius,
            "CARRIER_PINS"
          );
        }
        doc.addCircle(0.0, -spacing, 1.5, "STATOR_CENTER");
      }
    } else {
      // =========================================================================
      // РЕЖИМ 3: СБОРКА CAD В ЗАЦЕПЛЕНИИ (ASSEMBLY, ПО УМОЛЧАНИЮ)
      // Статор центрирован в (0,0), Диск 1 смещен на (+E, 0), Диск 2 на (-E, 0).
      // Зазор на роликах равен ровно 0.000 мм (идеальное математическое касание)!
      // =========================================================================

      // А) Ролики статора (неподвижный корпус, центр 0,0)
      if (includeStator && statorRollers.length > 0) {
        for (const r of statorRollers) {
          doc.addCircle(r.x, r.y, r.radius, "STATOR_ROLLERS");
        }
        doc.addCircle(0.0, 0.0, 1.5, "STATOR_CENTER");
      }

      // Б) Циклоидный диск 1: смещен строго на (+E, 0) вдоль оси X
      if (includeDisc1 && discPoints && discPoints.length > 0) {
        const shiftedDisc1 = discPoints.map(p => ({ x: p.x + E, y: p.y }));
        this.emitDiscCurve(doc, shiftedDisc1, "CAM_DISC_1", curveType, biarcTolerance);

        // Отверстие подшипника диска 1 в (+E, 0)
        if (includeBore && camBoreRadius > 0) {
          doc.addCircle(E, 0.0, camBoreRadius, "CAM_DISC_1");
        }

        // Отверстия под пальцы в диске 1 (смещены на +E)
        if (includeCarrierHoles && carrierHoles.length > 0) {
          for (const h of carrierHoles) {
            doc.addCircle(h.x + E, h.y, h.radius, "CARRIER_HOLES");
          }
        }
      }

      // В) Циклоидный диск 2 (если двухдисковый редуктор):
      // Смещен на (-E, 0) и повернут на угол 180° / Z1 (фаза противофазы)
      if (dualDisc && includeDisc2 && discPoints && discPoints.length > 0) {
        const phi = Math.PI / Z1; // 180° / Z1
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);

        const shiftedDisc2 = discPoints.map(p => ({
          x: (p.x * cosP - p.y * sinP) - E,
          y: p.x * sinP + p.y * cosP
        }));
        this.emitDiscCurve(doc, shiftedDisc2, "CAM_DISC_2", curveType, biarcTolerance);

        // Отверстие подшипника диска 2 в (-E, 0)
        if (includeBore && camBoreRadius > 0) {
          doc.addCircle(-E, 0.0, camBoreRadius, "CAM_DISC_2");
        }

        // Отверстия под пальцы в диске 2:
        // ВАЖНО: Пальцы водила в сборке центрированы в (0,0) при углах a_i.
        // Чтобы единые прямые пальцы водила проходили насквозь через оба диска (Диск 1 смещен на +E, Диск 2 на -E),
        // отверстия Диска 2 должны быть смещены на -E, но НЕ повернуты на угол phi!
        if (includeCarrierHoles && carrierHoles.length > 0) {
          for (const h of carrierHoles) {
            doc.addCircle(
              h.x - E,
              h.y,
              h.radius,
              "CARRIER_HOLES"
            );
          }
        }
      }

      // Г) Пальцы выходного вала (водило) — центр в (0,0)
      // Пальцы свободно проходят сквозь отверстия обоих дисков со свободным зазором 2*E
      if (includeCarrierPins && carrierN > 0) {
        for (let i = 0; i < carrierN; i++) {
          const a = (2 * Math.PI * i) / carrierN;
          doc.addCircle(
            carrierR * Math.cos(a),
            carrierR * Math.sin(a),
            carrierPinRadius,
            "CARRIER_PINS"
          );
        }
      }

      // Д) Эксцентрик на вал двигателя: ось в (0,0), шейка 1 на (+E, 0), шейка 2 на (-E, 0)
      if (includeEccentric && eccentric) {
        this.emitEccentricCam(doc, eccentric, E, dualDisc, 0.0, 0.0);
      }
    }

    return doc.toString();
  }

  static emitDiscCurve(doc, points, layerName, curveType = "biarc", biarcTolerance = 0.005) {
    if (!points || points.length === 0) return;

    if (curveType === "biarc") {
      const { arcs } = this.fitBiArcs(points, biarcTolerance);
      doc.addLwPolyline(arcs, layerName, true);
    } else if (curveType === "spline") {
      const { fitLoopPoints, controlPoints, knots } = this.buildClosedCubicSpline(points);
      doc.addSpline(fitLoopPoints, controlPoints, knots, layerName);
    } else {
      const cleanPts = this._dedupeClosedPoints(points);
      doc.addPolyline(cleanPts, layerName, true);
    }
  }

  static _dedupeClosedPoints(points) {
    if (!points || points.length < 2) return points || [];
    const last = points[points.length - 1];
    const first = points[0];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-6) {
      return points.slice(0, -1);
    }
    return points;
  }

  static profileCurveToDxf(points, layerName, curveType = "biarc", biarcTolerance = 0.005) {
    return this.formatDiscCurve(points, layerName, curveType, biarcTolerance);
  }

  /**
   * Сформировать DXF геометрию контура диска (Bi-Arc дуги, сплайн или классическая полилиния)
   */
  static formatDiscCurve(points, layerName, curveType = "biarc", biarcTolerance = 0.005) {
    if (!points || points.length === 0) return "";

    if (curveType === "biarc") {
      const { arcs } = this.fitBiArcs(points, biarcTolerance);
      return this.biArcsToDxf(arcs, layerName);
    } else if (curveType === "spline") {
      return this.splineToDxf(points, layerName);
    } else {
      return this.polylineToDxf(points, layerName);
    }
  }

  /**
   * Аппроксимация плотной цепочки точек последовательностью сопряженных дуг окружностей (Bi-Arc)
   * с заданной максимальной погрешностью tolerance (по умолчанию 0.005 мм = 5 микрон).
   * @param {Array<{x: number, y: number}>} points Исходные точки контура
   * @param {number} tolerance Допустимое радиальное отклонение в мм
   * @returns {{ arcs: Array<{x: number, y: number, bulge: number}>, globalMaxErr: number }}
   */
  static fitBiArcs(points, tolerance = 0.005) {
    if (!points || points.length < 3) {
      return { arcs: (points || []).map(p => ({ x: p.x, y: p.y, bulge: 0 })), globalMaxErr: 0 };
    }

    // Определяем длину уникальных точек (если последняя совпадает с первой)
    const isClosed = Math.hypot(points[0].x - points[points.length - 1].x, points[0].y - points[points.length - 1].y) < 1e-6;
    const N = isClosed ? points.length - 1 : points.length;
    const getPt = (idx) => points[idx % N];

    const arcs = [];
    let i = 0;
    let globalMaxErr = 0;

    const getCircle = (p1, p2, p3) => {
      const x1 = p1.x, y1 = p1.y, x2 = p2.x, y2 = p2.y, x3 = p3.x, y3 = p3.y;
      const D = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
      if (Math.abs(D) < 1e-12) return null;
      const ux = ((x1 * x1 + y1 * y1) * (y2 - y3) + (x2 * x2 + y2 * y2) * (y3 - y1) + (x3 * x3 + y3 * y3) * (y1 - y2)) / D;
      const uy = ((x1 * x1 + y1 * y1) * (x3 - x2) + (x2 * x2 + y2 * y2) * (x1 - x3) + (x3 * x3 + y3 * y3) * (x2 - x1)) / D;
      const R = Math.hypot(x1 - ux, y1 - uy);
      return { ux, uy, R };
    };

    const getBulge = (p1, p2, p3, c) => {
      const a1 = Math.atan2(p1.y - c.uy, p1.x - c.ux);
      const a2 = Math.atan2(p2.y - c.uy, p2.x - c.ux);
      const a3 = Math.atan2(p3.y - c.uy, p3.x - c.ux);
      let d2 = a2 - a1;
      while (d2 < 0) d2 += 2 * Math.PI;
      while (d2 >= 2 * Math.PI) d2 -= 2 * Math.PI;
      let d3 = a3 - a1;
      while (d3 < 0) d3 += 2 * Math.PI;
      while (d3 >= 2 * Math.PI) d3 -= 2 * Math.PI;
      const isCCW = (d2 < d3);
      const sweep = isCCW ? d3 : (2 * Math.PI - d3);
      if (sweep > Math.PI * 0.95) return null;
      const bulge = Math.tan(sweep / 4);
      return isCCW ? bulge : -bulge;
    };

    while (i < N) {
      let bestK = i + 1;
      let bestBulge = 0;
      let bestMaxErr = 0;

      // Жадный поиск наибольшего отрезка [i, k], укладывающегося в допуск
      const maxLookahead = Math.min(i + 150, N);
      for (let k = i + 2; k <= maxLookahead; k++) {
        const mid = Math.floor((i + k) / 2);
        const pStart = getPt(i);
        const pMid = getPt(mid);
        const pEnd = getPt(k);
        const c = getCircle(pStart, pMid, pEnd);
        if (!c) break;

        const bulge = getBulge(pStart, pMid, pEnd, c);
        if (bulge === null) break;

        let maxErr = 0;
        for (let j = i + 1; j < k; j++) {
          const pj = getPt(j);
          const d = Math.abs(Math.hypot(pj.x - c.ux, pj.y - c.uy) - c.R);
          if (d > maxErr) maxErr = d;
          if (maxErr > tolerance) break;
        }

        if (maxErr <= tolerance) {
          bestK = k;
          bestBulge = bulge;
          bestMaxErr = maxErr;
        } else {
          break;
        }
      }

      if (bestMaxErr > globalMaxErr) globalMaxErr = bestMaxErr;
      arcs.push({
        x: getPt(i).x,
        y: getPt(i).y,
        bulge: bestBulge
      });
      i = bestK;
    }

    return { arcs, globalMaxErr };
  }

  /**
   * Сформировать DXF сущность легковесной полилинии с дугами (LWPOLYLINE с Bulge)
   */
  static biArcsToDxf(arcs, layerName) {
    if (!arcs || arcs.length === 0) return "";
    let s = "0\nLWPOLYLINE\n";
    s += `8\n${layerName}\n`;
    s += `90\n${arcs.length}\n`;
    s += "70\n1\n"; // 70=1 замкнутая полилиния
    s += "43\n0.0\n";
    for (let i = 0; i < arcs.length; i++) {
      s += `10\n${arcs[i].x.toFixed(4)}\n`;
      s += `20\n${arcs[i].y.toFixed(4)}\n`;
      if (Math.abs(arcs[i].bulge) > 1e-6) {
        s += `42\n${arcs[i].bulge.toFixed(6)}\n`;
      }
    }
    return s;
  }

  /**
   * Построить точный замкнутый кубический B-сплайн (узлы + контрольные точки + опорные точки)
   * методом периодической сплайн-интерполяции с приведением к зажатому узловому вектору.
   */
  static buildClosedCubicSpline(points, sampleStep = 10) {
    const isClosed = Math.hypot(points[0].x - points[points.length - 1].x, points[0].y - points[points.length - 1].y) < 1e-6;
    const N = isClosed ? points.length - 1 : points.length;
    const step = N >= 30 ? sampleStep : Math.max(1, Math.floor(N / 12));

    const Q = [];
    for (let i = 0; i < N; i += step) {
      Q.push(points[i]);
    }
    const n = Q.length;

    if (n < 3) {
      const fitLoopPoints = [...Q, Q[0]];
      return {
        fitLoopPoints,
        controlPoints: fitLoopPoints,
        knots: [0, 0, 0, 0, 1, 1, 1, 1].slice(0, fitLoopPoints.length + 4)
      };
    }

    // Решаем циклическую трёхдиагональную систему C_{i-1} + 4 C_i + C_{i+1} = 6 Q_i
    // методом прогонки + формулой Шермана-Моррисона
    const diag = new Array(n).fill(4);
    diag[0] = 3;
    diag[n - 1] = 3;

    const solveTridiag = (rhs) => {
      const c = new Array(n).fill(0);
      const d = new Array(n).fill(0);
      c[0] = 1 / diag[0];
      d[0] = rhs[0] / diag[0];
      for (let i = 1; i < n; i++) {
        const denom = diag[i] - c[i - 1];
        c[i] = i < n - 1 ? 1 / denom : 0;
        d[i] = (rhs[i] - d[i - 1]) / denom;
      }
      const x = new Array(n);
      x[n - 1] = d[n - 1];
      for (let i = n - 2; i >= 0; i--) {
        x[i] = d[i] - c[i] * x[i + 1];
      }
      return x;
    };

    const u = new Array(n).fill(0);
    u[0] = 1;
    u[n - 1] = 1;
    const z = solveTridiag(u);

    const solvePeriodicAxis = (coords) => {
      const rhs = coords.map(v => 6 * v);
      const y = solveTridiag(rhs);
      const factor = (y[0] + y[n - 1]) / (1 + z[0] + z[n - 1]);
      return y.map((yi, idx) => yi - factor * z[idx]);
    };

    const cx = solvePeriodicAxis(Q.map(p => p.x));
    const cy = solvePeriodicAxis(Q.map(p => p.y));
    const C = cx.map((x, idx) => ({ x, y: cy[idx] }));

    // Приводим периодический сплайн к зажатому узловому вектору [0,0,0,0, 1..n-1, n,n,n,n]
    const controlPoints = [
      { x: Q[0].x, y: Q[0].y },
      { x: (2 * C[0].x + C[1].x) / 3, y: (2 * C[0].y + C[1].y) / 3 }
    ];
    for (let i = 1; i < n; i++) {
      controlPoints.push(C[i]);
    }
    controlPoints.push(
      { x: (C[n - 1].x + 2 * C[0].x) / 3, y: (C[n - 1].y + 2 * C[0].y) / 3 },
      { x: Q[0].x, y: Q[0].y }
    );

    const knots = [0, 0, 0, 0];
    for (let i = 1; i < n; i++) knots.push(i);
    knots.push(n, n, n, n);

    const fitLoopPoints = [...Q, Q[0]];
    return { fitLoopPoints, controlPoints, knots };
  }

  /**
   * Сформировать DXF сущность сплайна (SPLINE) с узлами, контрольными и опорными точками
   */
  static splineToDxf(points, layerName, sampleStep = 10) {
    if (!points || points.length === 0) return "";
    const { fitLoopPoints, controlPoints, knots } = this.buildClosedCubicSpline(points, sampleStep);

    let s = "0\nSPLINE\n";
    s += `8\n${layerName}\n`;
    s += "210\n0.0\n220\n0.0\n230\n1.0\n";
    s += "70\n9\n"; // closed (1) + planar (8)
    s += "71\n3\n"; // Степень 3
    s += `72\n${knots.length}\n`;
    s += `73\n${controlPoints.length}\n`;
    s += `74\n${fitLoopPoints.length}\n`;
    s += "42\n0.0000001\n43\n0.0000001\n44\n0.0000000001\n";

    for (let i = 0; i < knots.length; i++) {
      s += `40\n${knots[i].toFixed(6)}\n`;
    }
    for (let i = 0; i < controlPoints.length; i++) {
      s += `10\n${controlPoints[i].x.toFixed(6)}\n`;
      s += `20\n${controlPoints[i].y.toFixed(6)}\n`;
      s += "30\n0.0\n";
    }
    for (let i = 0; i < fitLoopPoints.length; i++) {
      s += `11\n${fitLoopPoints[i].x.toFixed(6)}\n`;
      s += `21\n${fitLoopPoints[i].y.toFixed(6)}\n`;
      s += "31\n0.0\n";
    }
    return s;
  }

  /**
   * Сформировать DXF сущность полилинии
   */
  static polylineToDxf(points, layerName) {
    const cleanPts = this._dedupeClosedPoints(points);
    let s = "0\nPOLYLINE\n";
    s += `8\n${layerName}\n`;
    s += "66\n1\n70\n1\n"; // 70=1 замкнутая полилиния
    s += "10\n0.0\n20\n0.0\n30\n0.0\n";
    for (let i = 0; i < cleanPts.length; i++) {
      s += "0\nVERTEX\n";
      s += `8\n${layerName}\n`;
      s += `10\n${cleanPts[i].x.toFixed(4)}\n`;
      s += `20\n${cleanPts[i].y.toFixed(4)}\n`;
      s += "30\n0.0\n";
    }
    s += "0\nSEQEND\n";
    return s;
  }

  /**
   * Сформировать DXF сущность окружности
   */
  static circleToDxf(cx, cy, radius, layerName) {
    let s = "0\nCIRCLE\n";
    s += `8\n${layerName}\n`;
    s += `10\n${cx.toFixed(4)}\n`;
    s += `20\n${cy.toFixed(4)}\n`;
    s += "30\n0.0\n";
    s += `40\n${radius.toFixed(4)}\n`;
    return s;
  }

  /**
   * Построить точный замкнутый контур отверстия вала с лыской (D-cut) из двух дуг и хорды
   */
  static _buildDcutVertices(rShaft, cutDepth, offsetX = 0, offsetY = 0) {
    const flatDist = rShaft - cutDepth;
    if (flatDist <= 0 || flatDist >= rShaft) return null;

    const angle = Math.acos(flatDist / rShaft);
    const yCut = rShaft * Math.sin(angle);
    const arcBulge = Math.tan((Math.PI - angle) / 4);

    return [
      { x: offsetX + flatDist, y: offsetY + yCut, bulge: arcBulge },
      { x: offsetX - rShaft, y: offsetY, bulge: arcBulge },
      { x: offsetX + flatDist, y: offsetY - yCut, bulge: 0 }
    ];
  }

  /**
   * Экспорт детали-эксцентрика (отверстие вала + шейки кулачков) в DxfDocument
   */
  static emitEccentricCam(doc, eccentric, E, dualDisc, offsetX = 0, offsetY = 0, layers = null) {
    const shaftLayer = layers ? layers.shaft : "MOTOR_SHAFT";
    const lobe1Layer = layers ? layers.lobe1 : "ECCENTRIC_CAM";
    const lobe2Layer = layers ? layers.lobe2 : "ECCENTRIC_CAM";

    const rShaft = eccentric.shaftD / 2;
    const rBearingId = eccentric.bearingId / 2;

    // Отверстие под вал двигателя в (offsetX, offsetY)
    if (eccentric.hasDcut) {
      const cutDepth = eccentric.dcutFlat !== undefined ? eccentric.dcutFlat : 0.5;
      const dcutVerts = this._buildDcutVertices(rShaft, cutDepth, offsetX, offsetY);
      if (dcutVerts) {
        doc.addLwPolyline(dcutVerts, shaftLayer, true);
      } else {
        doc.addCircle(offsetX, offsetY, rShaft, shaftLayer);
      }
    } else {
      doc.addCircle(offsetX, offsetY, rShaft, shaftLayer);
    }

    // Шейка 1: центр (+E, 0)
    doc.addCircle(offsetX + E, offsetY, rBearingId, lobe1Layer);

    // Шейка 2: центр (-E, 0)
    if (dualDisc) {
      doc.addCircle(offsetX - E, offsetY, rBearingId, lobe2Layer);
    }
  }

  /**
   * Экспорт детали-эксцентрика (отверстие вала + шейки кулачков)
   */
  static formatEccentricCam(eccentric, E, dualDisc, offsetX = 0, offsetY = 0) {
    let s = "";
    const rShaft = eccentric.shaftD / 2;
    const rBearingId = eccentric.bearingId / 2;

    if (eccentric.hasDcut) {
      const cutDepth = eccentric.dcutFlat !== undefined ? eccentric.dcutFlat : 0.5;
      const dcutVerts = this._buildDcutVertices(rShaft, cutDepth, offsetX, offsetY);
      if (dcutVerts) {
        s += this.biArcsToDxf(dcutVerts, "MOTOR_SHAFT");
      } else {
        s += this.circleToDxf(offsetX, offsetY, rShaft, "MOTOR_SHAFT");
      }
    } else {
      s += this.circleToDxf(offsetX, offsetY, rShaft, "MOTOR_SHAFT");
    }

    s += this.circleToDxf(offsetX + E, offsetY, rBearingId, "ECCENTRIC_CAM");
    if (dualDisc) {
      s += this.circleToDxf(offsetX - E, offsetY, rBearingId, "ECCENTRIC_CAM");
    }

    return s;
  }

  /**
   * Сгенерировать отдельный чистый чертёж детали "Эксцентрик" (кулачок на вал)
   */
  static generateEccentricOnly(eccentric, E, dualDisc = true) {
    const layers = [
      { name: "0", color: 7 },
      { name: "MOTOR_SHAFT_BORE", color: 3 },
      { name: "ECCENTRIC_LOBE_1", color: 4 },
      { name: "ECCENTRIC_LOBE_2", color: 6 }
    ];

    const doc = new DxfDocument("AC1015", layers);
    this.emitEccentricCam(doc, eccentric, E, dualDisc, 0, 0, {
      shaft: "MOTOR_SHAFT_BORE",
      lobe1: "ECCENTRIC_LOBE_1",
      lobe2: "ECCENTRIC_LOBE_2"
    });
    return doc.toString();
  }

  /**
   * Экспорт геометрии двухвенцового редуктора (Compound Cycloid) в DXF
   * @param {Object} options
   */
  static generateCompound(options) {
    const {
      compoundSolution,
      exportMode = "assembly", // 'assembly' | 'disc1_only' | 'disc2_only' | 'compound_both' | 'sheet_layout'
      curveType = "biarc",
      biarcTolerance = 0.005,
      includeStator1 = true,
      includeOutputRing = true,
      includeDisc1 = true,
      includeDisc2 = true,
      includeDowels = true,
      includeBore = true
    } = options;

    const sol = compoundSolution;
    const acadVer = curveType === "polyline" ? "AC1009" : "AC1015";
    const layers = [
      { name: "0", color: 7 },
      { name: "STATOR1_ROLLERS", color: 3 }, // Зеленый
      { name: "OUTPUT_ROLLERS", color: 2 },  // Желтый / янтарный
      { name: "COMPOUND_DISC_1", color: 4 }, // Циан
      { name: "COMPOUND_DISC_2", color: 6 }, // Пурпурный
      { name: "DOWEL_HOLES", color: 7 },     // Белый
      { name: "BORE_HOLE", color: 1 }        // Красный
    ];

    const doc = new DxfDocument(acadVer, layers);

    const boreRadius = sol.camBore / 2;
    const E = sol.E;

    if (exportMode === "disc1_only") {
      // Только Венец 1 в (0,0)
      this.emitDiscCurve(doc, sol.stage1.points, "COMPOUND_DISC_1", curveType, biarcTolerance);
      if (includeBore) {
        doc.addCircle(0, 0, boreRadius, "BORE_HOLE");
      }
      if (includeDowels && sol.useDowelPins && sol.dowelPins) {
        for (const p of sol.dowelPins) {
          doc.addCircle(p.x, p.y, p.radius, "DOWEL_HOLES");
        }
      }
    } else if (exportMode === "disc2_only") {
      // Только Венец 2 в (0,0)
      this.emitDiscCurve(doc, sol.stage2.points, "COMPOUND_DISC_2", curveType, biarcTolerance);
      if (includeBore) {
        doc.addCircle(0, 0, boreRadius, "BORE_HOLE");
      }
      if (includeDowels && sol.useDowelPins && sol.dowelPins) {
        for (const p of sol.dowelPins) {
          doc.addCircle(p.x, p.y, p.radius, "DOWEL_HOLES");
        }
      }
    } else if (exportMode === "sheet_layout") {
      // Раскладка 4 деталей на плоскости:
      const R1 = sol.R1;
      const R2 = sol.R2;
      const spacingX = (R1 + R2) * 1.35;
      const spacingY = (R1 + R2) * 1.35;

      // 1. Венец 1 в (0, 0)
      this.emitDiscCurve(doc, sol.stage1.points, "COMPOUND_DISC_1", curveType, biarcTolerance);
      doc.addCircle(0, 0, boreRadius, "BORE_HOLE");
      if (sol.useDowelPins && sol.dowelPins) {
        for (const p of sol.dowelPins) {
          doc.addCircle(p.x, p.y, p.radius, "DOWEL_HOLES");
        }
      }

      // 2. Венец 2 в (spacingX, 0)
      const d2Pts = sol.stage2.points.map(pt => ({ x: pt.x + spacingX, y: pt.y }));
      this.emitDiscCurve(doc, d2Pts, "COMPOUND_DISC_2", curveType, biarcTolerance);
      doc.addCircle(spacingX, 0, boreRadius, "BORE_HOLE");
      if (sol.useDowelPins && sol.dowelPins) {
        for (const p of sol.dowelPins) {
          doc.addCircle(p.x + spacingX, p.y, p.radius, "DOWEL_HOLES");
        }
      }

      // 3. Статор 1 ролики в (0, spacingY)
      for (const r of sol.stator1Rollers) {
        doc.addCircle(r.x, r.y + spacingY, r.radius, "STATOR1_ROLLERS");
      }

      // 4. Ролики кольца выхода в (spacingX, spacingY)
      for (const r of sol.outputRingRollers) {
        doc.addCircle(r.x + spacingX, r.y + spacingY, r.radius, "OUTPUT_ROLLERS");
      }
    } else {
      // 'assembly' (по умолчанию)
      if (includeStator1 && sol.stator1Rollers) {
        for (const r of sol.stator1Rollers) {
          doc.addCircle(r.x, r.y, r.radius, "STATOR1_ROLLERS");
        }
      }
      if (includeOutputRing && sol.outputRingRollers) {
        for (const r of sol.outputRingRollers) {
          doc.addCircle(r.x, r.y, r.radius, "OUTPUT_ROLLERS");
        }
      }

      // Венец 1 на (+E, 0)
      if (includeDisc1 && sol.stage1) {
        const d1Pts = sol.stage1.points.map(pt => ({ x: pt.x + E, y: pt.y }));
        this.emitDiscCurve(doc, d1Pts, "COMPOUND_DISC_1", curveType, biarcTolerance);
      }

      // Венец 2 на (+E, 0)
      if (includeDisc2 && sol.stage2) {
        const d2Pts = sol.stage2.points.map(pt => ({ x: pt.x + E, y: pt.y }));
        this.emitDiscCurve(doc, d2Pts, "COMPOUND_DISC_2", curveType, biarcTolerance);
      }

      // Центральное отверстие на (+E, 0)
      if (includeBore) {
        doc.addCircle(E, 0, boreRadius, "BORE_HOLE");
      }

      // Штифты сопряжения на (+E, 0)
      if (includeDowels && sol.useDowelPins && sol.dowelPins) {
        for (const p of sol.dowelPins) {
          doc.addCircle(p.x + E, p.y, p.radius, "DOWEL_HOLES");
        }
      }
    }

    return doc.toString();
  }

  /**
   * Скачать сгенерированный DXF как файл
   */
  static download(dxfContent, filename = "cycloid_gear.dxf") {
    const blob = new Blob([dxfContent], { type: "application/dxf;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}
