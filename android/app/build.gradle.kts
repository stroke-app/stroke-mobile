// CI passes the version and, once a real key exists, the release keystore.
// Without STROKE_KEYSTORE_FILE the release build falls back to the debug key.
val releaseKeystore: String? = System.getenv("STROKE_KEYSTORE_FILE")?.takeIf { it.isNotBlank() }

plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
  id("com.margelo.nitroui")
}

android {
  namespace = "com.example.strokemobile"
  compileSdk = 36
  ndkVersion = "29.0.14206865"
  defaultConfig {
    applicationId = "click.stroke.mobile"
    minSdk = 26
    targetSdk = 36
    versionCode = System.getenv("STROKE_VERSION_CODE")?.toIntOrNull() ?: 1
    versionName = System.getenv("STROKE_VERSION_NAME") ?: "0.1.0"
  }
  signingConfigs {
    getByName("debug") {
      storeFile = file("debug.keystore")
      storePassword = "android"
      keyAlias = "androiddebugkey"
      keyPassword = "android"
    }
    if (releaseKeystore != null) {
      create("release") {
        storeFile = file(releaseKeystore)
        storePassword = System.getenv("STROKE_KEYSTORE_PASSWORD")
        keyAlias = System.getenv("STROKE_KEY_ALIAS")
        keyPassword = System.getenv("STROKE_KEY_PASSWORD")
      }
    }
  }
  buildTypes {
    getByName("debug") {
      signingConfig = signingConfigs.getByName("debug")
    }
    getByName("release") {
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
      signingConfig = signingConfigs.getByName(if (releaseKeystore != null) "release" else "debug")
    }
  }
}

dependencies {
  val runtime = project(":runtime")
  implementation(runtime)
}
