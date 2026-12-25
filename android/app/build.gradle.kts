plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }

android {
    namespace = "com.dacjandorniok.gymbro"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.dacjandorniok.gymbro"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "2.1"
        buildConfigField("String", "APP_URL", "\"https://dacjandorniok.github.io/gym-bro-app/\"")
    }
    buildTypes {
        // The test build shows a local copy of the web app in phone-only mode, so tests never touch real accounts.
        debug { applicationIdSuffix = ".test"; buildConfigField("String", "APP_URL", "\"http://localhost:4173/\"") }
        release { isMinifyEnabled = false } // unsigned here; signed outside CI
    }
    buildFeatures { buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    lint { checkReleaseBuilds = false; abortOnError = false }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.webkit:webkit:1.12.1")
}
