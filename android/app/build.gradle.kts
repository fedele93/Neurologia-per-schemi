// Modulo app: una WebView che mostra il sito statico impacchettato negli
// asset dell'APK. Il sito NON viene duplicato nel repository: a ogni build il
// task `copySiteAssets` lo copia dalla radice del repo (due livelli sopra)
// in build/generated/site/www, escludendo ciò che nell'app non serve.
plugins {
    id("com.android.application")
}

// ---- Versione dell'app -----------------------------------------------------
// Il workflow di release passa versione e codice dal tag git (es. v1.4.0).
// In locale, senza parametri, si ottiene una build "0.0.0-dev".
//   versionName: stringa mostrata all'utente (es. "1.4.0")
//   versionCode: intero crescente che Android usa per capire se un APK è più
//                nuovo di quello installato (da v1.4.0 -> 10400)
val appVersionName: String = (project.findProperty("appVersionName") as String?) ?: "0.0.0-dev"
val appVersionCode: Int = ((project.findProperty("appVersionCode") as String?) ?: "1").toInt()

// ---- Firma di release ------------------------------------------------------
// Le credenziali arrivano solo da variabili d'ambiente (nel CI: GitHub Secrets).
// Se mancano, la build di release produce un APK non firmato (non installabile):
// il workflow lo segnala prima di arrivare qui.
val keystorePath: String? = System.getenv("ANDROID_KEYSTORE_PATH")
val keystorePassword: String? = System.getenv("ANDROID_KEYSTORE_PASSWORD")
val signingKeyAlias: String? = System.getenv("ANDROID_KEY_ALIAS")
val signingKeyPassword: String? = System.getenv("ANDROID_KEY_PASSWORD")
val hasReleaseSigning = keystorePath != null && keystorePath.isNotBlank() && file(keystorePath).exists()

android {
    namespace = "it.neurologiaperschemi.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "it.neurologiaperschemi.app"
        minSdk = 24
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersionName
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(keystorePath!!)
                storePassword = keystorePassword
                keyAlias = signingKeyAlias
                keyPassword = signingKeyPassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // Genera la classe BuildConfig (VERSION_NAME, VERSION_CODE): la usa
    // UpdateChecker per confrontare la versione installata con l'ultima
    // release su GitHub. Dall'AGP 8 va abilitata esplicitamente.
    buildFeatures {
        buildConfig = true
    }

    // Niente lint "vital" nella build di release: scarica a ogni build librerie
    // da Maven Central e il 18/12/2026 un rifiuto temporaneo del server
    // (HTTP 429) ha fatto fallire la release v2.0.5. L'app è un contenitore
    // WebView del sito e la build di prova non esegue lint, quindi non si perde
    // un controllo che prima ci fosse in modo affidabile.
    lint {
        checkReleaseBuilds = false
    }

    // Gli asset del sito vengono generati dal task copySiteAssets (sotto).
    sourceSets {
        getByName("main") {
            assets.srcDir(layout.buildDirectory.dir("generated/site"))
            // Testo delle novità (novita.txt), dal task generateChangelog (sotto).
            assets.srcDir(layout.buildDirectory.dir("generated/changelog"))
        }
    }
}

// ---- Copia del sito negli asset -------------------------------------------
val siteRoot = rootProject.projectDir.parentFile   // radice del repository
val siteAssetsDir = layout.buildDirectory.dir("generated/site/www")

val copySiteAssets by tasks.registering(Sync::class) {
    description = "Copia il sito statico (radice del repo) negli asset dell'app."
    from(siteRoot) {
        // Cose che nell'APK non servono o non devono finirci.
        exclude(".git/**", ".github/**", "android/**", "pipeline/**")
        exclude(".gitignore", "README.md")
        // Sorgenti degli strumenti: nell'app serve solo la versione costruita (strumenti/codici).
        exclude("strumenti-src/**")
        // Report delle revisioni editoriali: documentazione, non parte del sito.
        exclude("revisioni/**")
        // I PDF pesano ~47 MB: restano online, l'app li apre nel browser.
        exclude("pdf/**")
        // Il service worker serve solo al sito web: nell'app i file sono già
        // locali e la registrazione fallirebbe comunque (viene ignorata).
        exclude("sw.js")
    }
    into(siteAssetsDir)
}

// ---- Novità della versione -------------------------------------------------
// Scrive assets/novita.txt: il testo che l'app mostra una sola volta, alla
// prima apertura dopo un aggiornamento (vedi WhatsNew.java).
//   1. Se esiste android/novita/<versione>.txt (es. novita/1.7.0.txt) usa quel
//      testo, scritto a mano.
//   2. Altrimenti elenca i titoli dei commit (esclusi i merge) dalla release
//      precedente, cioè dal tag v* più recente (per data) che non punta al
//      commit corrente.
// Senza git, o senza cronologia, il file resta vuoto e l'app non mostra nulla.
val changelogDir = layout.buildDirectory.dir("generated/changelog")
val manualChangelogDir = rootProject.file("novita")

val generateChangelog by tasks.registering {
    description = "Scrive novita.txt con le novità della versione."
    outputs.dir(changelogDir)
    outputs.upToDateWhen { false }   // dipende dalla cronologia git: si rifà sempre
    doLast {
        fun git(vararg args: String): String? = try {
            val process = ProcessBuilder("git", *args)
                .directory(siteRoot)
                .redirectError(ProcessBuilder.Redirect.DISCARD)
                .start()
            val out = process.inputStream.bufferedReader().readText()
            if (process.waitFor() == 0) out.trim() else null
        } catch (e: Exception) {
            null
        }

        val manual = File(manualChangelogDir, appVersionName.removeSuffix("-dev") + ".txt")
        val text = if (manual.isFile) {
            manual.readText().trim()
        } else {
            val head = git("rev-parse", "HEAD")
            val previousTag = git("tag", "--list", "v*", "--merged", "HEAD", "--sort=-creatordate")
                ?.lines()
                ?.firstOrNull { it.isNotBlank() && git("rev-list", "-n", "1", it) != head }
            val range = if (previousTag != null) "$previousTag..HEAD" else "HEAD"
            val subjects = git("log", "--no-merges", "--max-count=40", "--pretty=format:%s", range)
                ?.lines()?.filter { it.isNotBlank() } ?: emptyList()
            logger.lifecycle("Novità: ${subjects.size} commit da ${previousTag ?: "inizio cronologia"}")
            subjects.joinToString("\n") { "• $it" }
        }
        val out = changelogDir.get().asFile
        out.mkdirs()
        File(out, "novita.txt").writeText(text + "\n")
    }
}

tasks.named("preBuild") {
    dependsOn(copySiteAssets, generateChangelog)
}

dependencies {
    // Le librerie AndroidX portano con se', in versioni diverse, i pezzi della
    // libreria standard Kotlin (stdlib, stdlib-jdk7, stdlib-jdk8): il BOM le
    // allinea tutte alla stessa versione, altrimenti la build fallisce per
    // "Duplicate class kotlin.*".
    implementation(platform("org.jetbrains.kotlin:kotlin-bom:1.9.24"))
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.webkit:webkit:1.14.0")
}
