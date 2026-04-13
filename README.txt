----- ESCENA -----

El fondo de la escena simula el espacio con estrellas de fondo, que se mueven a velocidades distintas imitando el efecto paralaje.
Para evitar los problemas de precisión de WebGL cuando los objetos están lejos del centro, la nave realmente siempre esta centrada (solo rota) y es todo lo demás lo que se mueve,
pero a partir de aquí vamos a hablar de "mover la nave" por simplicidad.

----- CÁMARA -----

La cámara está prácticamente quieta, cambiando ligeramente su dirección de enfoque según la velocidad de la nave

----- NAVE -----

La nave puede moverse en horizontal y vertical, pero no hacia adelante ni hacia atrás. También puede disparar para destruir los asteroides.

----- ASTEROIDES -----

Lo asteroides se generan proceduralmente al inicio de la partida usando "IcosahedronGeometry" y una función que simula "perlin noise". Se generan 20 modelos que serán utilizados aleatoriamente durante toda la partida. Hay 2 tamaños de asteroides: grandes y pequeños.
Al destruir uno grande, disparándole o porque se choca con otro, se divide en entre 2 y 4 pequeños. Los pequeños se destruyen completamente si chocan con otro o les disparamos. Para mejorar el rendimiento, se utiliza "object pooling" para evitar la
instanciación y destrucción constante de objetos.

Los asteroides tienen una velocidad base que va aumentando, más un componente aleatorio, y una rotación también aleatoria. Al partirse un asteroide grande en pequeños, los pequeños siguen (aproximadamente) el principio de conservación del momento.
Es decir, que la suma de las velocidades de los nuevos fragmentos es similar a la velocidad del asteroide inicial.

----- COLISIONES -----

Las colisiones que necersitamos son:

- Entre asteroides: Se calcula simplemente por su radio
- Entre disparos y asteroides: Se calculan por cercanía de posiciones. Un raycast sería más costoso.
- Entre la nave y los asteroides: Aquí si que hay que hacer una colisión más exacta teniendo en cuenta la geometría de la nave, ya que no es aproximable a una esfera como los asteroides. No queremos que el jugador pierda porque un asteroide pase cerca
pero sin tocar la nave, o que los asteroides atraviesen las alas sin colisionar. Para evitar calculos complejos con las propias mallas, la nave tiene un "mesh" oculto interno que es su caja de colisiones real: consta de 3 esferas a lo largo del cuerpo
y un rectángulo en las alas, ya que son figuras sencillas para calcular colisiones matemáticamente, sin simulaciones complejas.

----- ILUMINACION -----

Los tipos de iluminación presentes son:

- "Ambient light": luz general de la escena.
- "Directional light": hay 2. simulando estrellas cercanas desde 2 angulos distintos, creando reflejos en la nave y en los asteroides.
- "Punctual light": Una luz rojiza en la tovera de la nave, simulando la iluminación del fuego que sale. También los disparos tienen una de color verde neón.
- "Spotlight": Simula el faro delanteros de la nave, creando un cono de luz hacia delante que sirve para dar sensación de cercanía, ya que los asteroides se iluminan al acercarse a la nave.

----- PARTICULAS Y EFECTOS -----

Se utilizan las siguientes partículas:

- Particulas anaranjadas para la salida del motor.
- Particulas grises y anaranjadas para las explosiones de los asteroides.

También se aplica un efecto "Bloom" en postprocesado para resaltar los brillos.

----- SONIDO -----

- Musica de fondo "loopeable" que se acelera con el tiempo.
- Efectos de sonido de los disparos.
- Efectos de sonido de las explosiones.

Para los efectos de sonido, para que no suenen todos igual, pero tampoco tener muchos archivos de audio, se utiliza uno solo por cada tipo, y se modifica ligeramente por código cada vez que suena.

----- INTERFAZ -----

- Barra de carga de disparos
- Contador de puntos

----- RENDIMIENTO -----

Para mejorar el rendimiento se ha utilizado:

- Object pooling para los asteroides, disparos y partículas (estrellas, fuego, explosiones...).
- Reutilización de mallas en los asteroides (20 prototipos que se clonan)
- Geometrías con relativamente pocos polígonos.
- Limpieza de memoria entre partidas.

Este último es muy importante, ya que durante las pruebas me di cuenta de que cada vez iba peor, por lo que estaba generando algún tipo de caché en el navegador o llenando la memoria de la gráfica. Resultó ser lo segundo,
porque las geometrías, materiales, texturas y eventos de anteriores partidas se iban acumulando.